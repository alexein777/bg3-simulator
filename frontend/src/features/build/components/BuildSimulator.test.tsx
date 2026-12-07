import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';

import type {
    AcSweepRequest,
    AttackStepRequest,
    TurnSimulationRequest,
    TurnSimulationResponse,
    TurnStepRequest,
} from '../../../api/types';
import { blobText } from '../../../test/blobText';
import warlockFixture from '../fixtures/agonising-warlock-5.request.json';
import fireballFixture from '../fixtures/warlock-fireball.request.json';
import fixture from '../fixtures/thief-rogue-4.request.json';
import { BuildSimulator } from './BuildSimulator';

function response(mean: number): TurnSimulationResponse {
    return {
        sample_size: 10_000,
        seed: 42,
        metrics: {
            mean_damage: mean,
            stddev_damage: 6.1,
            median_damage: 15,
            p90_damage: 25,
            p95_damage: 28,
            max_damage: 44,
            total_damage: mean * 10_000,
            zero_damage_rate: 0.06,
            hit_rate: 0.598,
            crit_rate: 0.047,
            miss_rate: 0.402,
            nat1_rate: 0.05,
            failed_save_rate: null,
            mean_damage_per_save: null,
        },
        damage_by_source: [
            { kind: 'class_feature', name: 'Sneak Attack', mean_damage: 7.14 },
            { kind: 'attribute', name: 'Dexterity', mean_damage: 2.2 },
        ],
    };
}

type Reply = { ok: boolean; body: unknown; status?: number; headers?: Record<string, string> };

/** One row per requested AC, with damage falling by 0.5 per AC. */
function sweepReply(request: AcSweepRequest): Reply {
    return {
        ok: true,
        body: {
            seed: request.seed,
            rows: request.ac_values.map((ac) => ({
                ac,
                sample_size: request.iterations,
                metrics: response(20 - ac / 2).metrics,
            })),
        },
    };
}

/**
 * Stub fetch: /health answers ok, each turn simulation gets the next queued
 * reply, and each sweep the next queued sweep reply (by default, a generated one).
 */
function stubApiWith({ turns, sweeps = [] }: { turns: Reply[]; sweeps?: Reply[] }) {
    const turnQueue = [...turns];
    const sweepQueue = [...sweeps];
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
        if (url.endsWith('/health')) {
            return { ok: true, status: 200, headers: new Headers(), json: async () => ({ status: 'ok' }) };
        }
        const reply = url.endsWith('/sweep/ac')
            ? (sweepQueue.shift() ?? sweepReply(JSON.parse(init?.body as string) as AcSweepRequest))
            : (turnQueue.shift() ?? { ok: false, body: 'no reply queued' });
        return {
            ok: reply.ok,
            status: reply.status ?? (reply.ok ? 200 : 422),
            headers: new Headers(reply.headers),
            json: async () => reply.body,
            text: async () => (typeof reply.body === 'string' ? reply.body : JSON.stringify(reply.body)),
        };
    });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
}

function stubApi(...turns: Reply[]) {
    return stubApiWith({ turns });
}

function sentBodies<T>(fetchMock: ReturnType<typeof stubApi>, path: string): T[] {
    return fetchMock.mock.calls
        .filter(([url]) => url.endsWith(path))
        .map(([, init]) => JSON.parse(init?.body as string) as T);
}

const sentRequests = (fetchMock: ReturnType<typeof stubApi>) =>
    sentBodies<TurnSimulationRequest>(fetchMock, '/simulations/turns');
/** A sent step that must make attack rolls. */
function attackStep(step: TurnStepRequest): AttackStepRequest {
    if (!('attack' in step)) {
        throw new Error(`${step.name} forces a save`);
    }
    return step;
}
const sentSweeps = (fetchMock: ReturnType<typeof stubApi>) =>
    sentBodies<AcSweepRequest>(fetchMock, '/sweep/ac');

const turnPanel = () => screen.getByRole('region', { name: 'Your turn' });
const attackCards = () => within(turnPanel()).queryAllByRole('listitem', { name: /^Attack \d+$/ });
const attackCard = (n: number) => within(turnPanel()).getByRole('listitem', { name: `Attack ${n}` });
const runButton = () => screen.getByRole('button', { name: 'Run simulation' });
const headline = (value: string) => screen.findByText(value, { selector: '.headline-value' });
const chartReadout = () => document.querySelector('.chart-readout') as HTMLElement;

/** Click Run, and wait until the run and its charts have finished. */
async function runAndSettle(user: ReturnType<typeof userEvent.setup>) {
    await user.click(runButton());
    await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Run simulation' })).toBeEnabled();
    });
}

describe('BuildSimulator', () => {
    test('starts from the Thief Rogue example and explains each attack', async () => {
        stubApi();
        render(<BuildSimulator />);

        expect(await screen.findByText('Simulator online')).toBeInTheDocument();
        expect(attackCards()).toHaveLength(3);
        const main = attackCard(1);
        expect(within(main).getByText('Main hand: Dagger +1')).toBeInTheDocument();
        expect(within(main).getByText('1d4 + 5 piercing')).toBeInTheDocument();
        expect(within(main).getByText('Sneak Attack 2d6 on a hit')).toBeInTheDocument();
        expect(within(attackCard(2)).getByText('1d4 + 1 piercing')).toBeInTheDocument();
        expect(within(attackCard(2)).getByText('Sneak Attack 2d6 if not used yet')).toBeInTheDocument();
        expect(within(attackCard(3)).getByText('Sneak Attack 2d6 if not used yet')).toBeInTheDocument();
        expect(
            within(turnPanel()).getByText(
                'Sneak Attack: once per turn, on the first eligible attack that hits.',
            ),
        ).toBeInTheDocument();
        expect(within(attackCard(2)).getByText('Bonus action')).toBeInTheDocument();
        expect(screen.getByLabelText('Actions: 1 of 1 used')).toBeInTheDocument();
        expect(screen.getByLabelText('Bonus actions: 2 of 2 used')).toBeInTheDocument();
    });

    test('runs the compiled build and shows results, the breakdown and the change', async () => {
        const fetchMock = stubApi(
            { ok: true, body: response(16.21) },
            { ok: true, body: response(9.07) },
        );
        // jsdom has no scrollIntoView; record calls instead.
        const scrollIntoView = vi.fn();
        Element.prototype.scrollIntoView = scrollIntoView;
        const user = userEvent.setup();
        render(<BuildSimulator />);

        await user.click(runButton());

        expect(await headline('16.21')).toBeInTheDocument();
        expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'nearest' });
        expect(
            screen.getByText('Thief Rogue 4 vs AC 16 · 10,000 turns · seed 42 · ± is the 95% margin from dice luck'),
        ).toBeInTheDocument();
        expect(screen.getByText('±0.12')).toBeInTheDocument(); // 1.96 × 6.1 / √10,000
        const breakdown = screen.getByText('Where the damage comes from').nextElementSibling as HTMLElement;
        expect(within(breakdown).getByText('Sneak Attack')).toBeInTheDocument();
        expect(within(breakdown).getByText('7.14')).toBeInTheDocument();
        expect(sentRequests(fetchMock)).toEqual([fixture]);

        await user.click(screen.getByLabelText(/An ally is next to the target/));
        await user.click(runButton());

        expect(await headline('9.07')).toBeInTheDocument();
        expect(
            screen.getByText('−7.14 vs previous run (Thief Rogue 4: 16.21 at AC 16)'),
        ).toBeInTheDocument();
        const second = sentRequests(fetchMock)[1];
        expect(second.plan.steps.every((s) => attackStep(s).attack.once_per_turn_damage.length === 0)).toBe(true);
        delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    });

    test('charts damage vs AC after the run, with the run itself at the target AC', async () => {
        const fetchMock = stubApi(
            { ok: true, body: response(16.21) },
            { ok: true, body: response(9.07) },
        );
        const user = userEvent.setup();
        render(<BuildSimulator />);

        await user.click(runButton());

        const chart = await screen.findByRole('slider', { name: 'Damage vs AC' });
        expect(sentSweeps(fetchMock)).toEqual([
            {
                iterations: 10_000,
                seed: 42,
                ac_values: [10, 12, 14, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36],
                plan: fixture.plan,
                budget_spec: fixture.budget_spec,
                target_defenses: fixture.target_defenses,
                target_saves: fixture.target_saves,
            },
        ]);
        expect(chart).toHaveAttribute('aria-valuetext', 'AC 16: 16.21 damage per turn');
        fireEvent.keyDown(chart, { key: 'Home' });
        expect(within(chartReadout()).getByText('AC 10')).toBeInTheDocument();
        expect(within(chartReadout()).getByText('15.00')).toBeInTheDocument();

        await user.click(runButton());
        await waitFor(() => {
            expect(sentSweeps(fetchMock)).toHaveLength(2);
        });
        expect(await within(chartReadout()).findByText('Previous run 16.21 (−7.14)')).toBeInTheDocument();
        expect(within(chartReadout()).getByText('9.07')).toBeInTheDocument();
    });

    test('a failed chart keeps the run results and explains itself', async () => {
        stubApiWith({
            turns: [{ ok: true, body: response(16.21) }],
            sweeps: [{ ok: false, body: 'sweep exploded' }],
        });
        const user = userEvent.setup();
        render(<BuildSimulator />);

        await user.click(runButton());

        expect(
            await screen.findByText("Couldn't chart damage vs AC. API request failed (422): sweep exploded"),
        ).toBeInTheDocument();
        expect(await headline('16.21')).toBeInTheDocument();
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        expect(runButton()).toBeEnabled();
    });

    test('explains when Sneak Attack cannot trigger, and advantage brings it back', async () => {
        stubApi();
        const user = userEvent.setup();
        render(<BuildSimulator />);

        await user.click(screen.getByLabelText(/An ally is next to the target/));

        const main = attackCard(1);
        expect(
            within(main).getByText('No Sneak Attack: needs advantage or an ally next to the target.'),
        ).toBeInTheDocument();
        expect(
            within(turnPanel()).queryByText(/once per turn, on the first eligible attack/),
        ).not.toBeInTheDocument();
        await user.click(within(main).getByRole('radio', { name: 'Advantage' }));
        expect(within(attackCard(1)).getByText('Sneak Attack 2d6 on a hit')).toBeInTheDocument();
    });

    test('add buttons follow the remaining actions and bonus actions', async () => {
        stubApi();
        const user = userEvent.setup();
        render(<BuildSimulator />);

        const addMain = screen.getByRole('button', { name: /Main-hand attack/ });
        const addOff = screen.getByRole('button', { name: /Off-hand attack/ });
        expect(addMain).toBeDisabled();
        expect(addOff).toBeDisabled();
        expect(screen.getByText('No bonus actions left.')).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Remove attack 3' }));
        expect(attackCards()).toHaveLength(2);
        expect(addOff).toBeEnabled();

        await user.click(addOff);
        expect(attackCards()).toHaveLength(3);
        expect(within(attackCard(3)).getByText('Off hand: Dagger +1')).toBeInTheDocument();

        await user.click(screen.getByLabelText(/Action Surge/));
        expect(addMain).toBeEnabled();
        await user.click(screen.getByRole('button', { name: 'Fill turn' }));
        expect(attackCards()).toHaveLength(4);
        expect(screen.getByLabelText('Actions: 2 of 2 used')).toBeInTheDocument();
    });

    test('a two-handed weapon empties the off hand and blocks off-hand attacks', async () => {
        const fetchMock = stubApi();
        const user = userEvent.setup();
        render(<BuildSimulator />);

        await user.selectOptions(screen.getByLabelText('Main hand'), 'greatsword');

        expect(screen.getByLabelText('Off hand')).toBeDisabled();
        expect(screen.getByLabelText('Off hand')).toHaveValue('empty');
        expect(screen.getByText('Your Greatsword needs both hands.')).toBeInTheDocument();
        expect(
            within(attackCard(2)).getByText('Off-hand attacks need a weapon in your off hand.'),
        ).toBeInTheDocument();
        expect(screen.getByText('Fix these to run:')).toBeInTheDocument();
        expect(runButton()).toBeDisabled();

        await user.click(screen.getByRole('button', { name: 'Remove attack 3' }));
        await user.click(screen.getByRole('button', { name: 'Remove attack 2' }));

        expect(runButton()).toBeEnabled();
        // Not finesse, so STR 8 (-1) applies; the +1 enchantment cancels it out.
        expect(within(attackCard(1)).getByText('2d6 slashing')).toBeInTheDocument();
        expect(within(attackCard(1)).getByText('+2')).toBeInTheDocument();
        expect(sentRequests(fetchMock)).toEqual([]);
    });

    test('loads the Champion Fighter example', async () => {
        stubApi();
        const user = userEvent.setup();
        render(<BuildSimulator />);

        await user.click(screen.getByRole('button', { name: 'Champion Fighter 4' }));

        expect(attackCards()).toHaveLength(1);
        const card = attackCard(1);
        expect(within(card).getByText('1d12 + 6 slashing')).toBeInTheDocument();
        expect(within(card).getByText('Crits on 19–20')).toBeInTheDocument();
        expect(within(card).getByText('Great Weapon Fighting')).toBeInTheDocument();
        expect(within(card).getByText('Savage Attacker')).toBeInTheDocument();
        expect(screen.getByLabelText('Name')).toHaveValue('Champion Fighter 4');
    });

    test('crits can go down to 10–20, and the threshold is sent', async () => {
        const fetchMock = stubApi({ ok: true, body: response(20) });
        const user = userEvent.setup();
        render(<BuildSimulator />);
        const crit = screen.getByLabelText('Critical hits on');

        const options = within(crit).getAllByRole('option');
        expect(options.map((option) => option.textContent)).toEqual([
            'Natural 20',
            '19–20: Improved Critical Hit (Champion 3)',
            '18–20: lowered by 2',
            '17–20: lowered by 3',
            '16–20: lowered by 4',
            '15–20: lowered by 5',
            '14–20: lowered by 6',
            '13–20: lowered by 7',
            '12–20: lowered by 8',
            '11–20: lowered by 9',
            '10–20: lowered by 10',
        ]);
        await user.selectOptions(crit, '10');

        expect(within(attackCard(1)).getByText('Crits on 10–20')).toBeInTheDocument();
        await runAndSettle(user);
        const [sent] = sentRequests(fetchMock);
        // The Thief Rogue's three dagger attacks.
        expect(sent.plan.steps.map((s) => attackStep(s).attack.crit_min)).toEqual([10, 10, 10]);
    });

    test("a weapon's own extra damage, named and typed in, reaches its card", async () => {
        stubApi();
        const user = userEvent.setup();
        render(<BuildSimulator />);
        await user.click(screen.getByRole('button', { name: 'Champion Fighter 4' }));

        const equipment = screen.getByRole('region', { name: 'Equipment' });
        await user.click(within(equipment).getByRole('button', { name: '+ Extra damage on hit' }));
        const extra = within(equipment).getByRole('group', { name: 'Main hand extra damage 1' });
        await user.type(within(extra).getByLabelText('Name (optional)'), 'Flame Tongue');
        await user.clear(within(extra).getByLabelText('Dice'));
        await user.type(within(extra).getByLabelText('Dice'), '2');
        await user.selectOptions(within(extra).getByLabelText('Die'), 'd6');
        await user.type(within(extra).getByLabelText('Flat'), '{Backspace}1');

        const card = attackCard(1);
        expect(card.querySelector('.attack-summary')).toHaveTextContent('1d12 + 6 slashing + 2d6 fire + 1 fire');
        expect(card.querySelector('.attack-bonuses')).toHaveTextContent('Bonuses: Flame Tongue +2d6 + 1 fire');
    });

    describe('cantrips', () => {
        test('the Agonising Warlock example casts two beams of Eldritch Blast', async () => {
            const fetchMock = stubApi({ ok: true, body: response(11.87) });
            const user = userEvent.setup();
            render(<BuildSimulator />);

            await user.click(screen.getByRole('button', { name: 'Agonising Warlock 5' }));

            expect(attackCards()).toHaveLength(1);
            const card = attackCard(1);
            expect(within(card).getByText('Eldritch Blast')).toBeInTheDocument();
            expect(within(card).getByText('+7')).toBeInTheDocument();
            expect(within(card).getByText('1d10 + 4 force')).toBeInTheDocument();
            expect(within(card).getByText('2 beams, each rolls to hit')).toBeInTheDocument();
            expect(within(card).getByText('Ranged spell attack')).toBeInTheDocument();
            expect(within(card).getByLabelText('Spell')).toHaveValue('eldritch_blast');
            expect(screen.getByLabelText('Actions: 1 of 1 used')).toBeInTheDocument();
            expect(
                screen.getByText('Spell attacks: +7 to hit (Charisma +4, proficiency +3). Spell save DC 15.'),
            ).toBeInTheDocument();
            expect(screen.getByLabelText(/Agonising Blast/)).toBeChecked();

            await user.click(runButton());

            await waitFor(() => {
                expect(sentRequests(fetchMock)).toEqual([warlockFixture]);
            });
        });

        test('a cantrip takes a whole action next to weapon attacks', async () => {
            stubApi();
            const user = userEvent.setup();
            render(<BuildSimulator />);
            const addCantrip = screen.getByRole('button', { name: /^\+ Spell\s*Action$/ });
            expect(addCantrip).toBeDisabled();

            await user.click(screen.getByLabelText(/Action Surge/));
            await user.click(addCantrip);

            expect(attackCards()).toHaveLength(4);
            const cast = attackCard(4);
            expect(within(cast).getByText('Fire Bolt')).toBeInTheDocument();
            expect(within(cast).getByText('Action')).toBeInTheDocument();
            // INT 10 adds nothing: proficiency only.
            expect(within(cast).getByText('+2')).toBeInTheDocument();
            expect(within(cast).getByText('1d10 fire')).toBeInTheDocument();
            expect(within(cast).queryByText(/Sneak Attack/)).toBeNull();
            expect(screen.getByLabelText('Actions: 2 of 2 used')).toBeInTheDocument();
            expect(addCantrip).toBeDisabled();
            expect(screen.getByText('All actions are planned.')).toBeInTheDocument();

            await user.click(screen.getByRole('button', { name: 'Remove attack 4' }));
            expect(addCantrip).toBeEnabled();
        });

        test("a started Attack action's Extra Attack can't hold a cantrip", async () => {
            stubApi();
            const user = userEvent.setup();
            render(<BuildSimulator />);
            await user.click(screen.getByRole('button', { name: 'Champion Fighter 4' }));

            await user.selectOptions(screen.getByLabelText('Attacks per Attack action'), '2');

            expect(screen.getByRole('button', { name: /^\+ Spell\s*Action$/ })).toBeDisabled();
            expect(screen.getByRole('button', { name: /Main-hand attack/ })).toBeEnabled();
            expect(
                screen.getByText(
                    "A spell needs a whole action. What's left is 1 Extra Attack in the Attack action you started.",
                ),
            ).toBeInTheDocument();
            expect(
                screen.getByLabelText('Actions: 1 of 1 used'),
            ).toHaveTextContent('2 attacks per Attack action · 1 Extra Attack left');
        });

        test('changing the cantrip and the spellcasting ability changes what is sent', async () => {
            const fetchMock = stubApi({ ok: true, body: response(20) });
            const user = userEvent.setup();
            render(<BuildSimulator />);
            await user.click(screen.getByLabelText(/Action Surge/));
            await user.click(screen.getByRole('button', { name: /^\+ Spell\s*Action$/ }));
            const cast = attackCard(4);

            await user.selectOptions(within(cast).getByLabelText('Spell'), 'shocking_grasp');
            await user.selectOptions(screen.getByLabelText('Spellcasting ability'), 'wisdom');

            expect(within(cast).getByText('Shocking Grasp')).toBeInTheDocument();
            expect(within(cast).getByText('Melee spell attack')).toBeInTheDocument();
            expect(within(cast).getByText(/advantage against a target in metal armour/i)).toBeInTheDocument();
            expect(within(cast).getByText('+3')).toBeInTheDocument(); // WIS 12: +1
            await runAndSettle(user);

            const [sent] = sentRequests(fetchMock);
            expect(sent.budget_spec).toEqual({ actions: 2, bonus_actions: 2 });
            expect(sent.plan.steps.map((step) => step.name)).toEqual([
                '1. Main hand: Dagger +1',
                '2. Off hand: Dagger +1',
                '3. Off hand: Dagger +1',
                '4. Shocking Grasp',
            ]);
            expect(attackStep(sent.plan.steps[3]).attack.damage.components[0]).toMatchObject({
                pool_label: '1d8',
                damage_type: 'lightning',
            });
        });
    });

    describe('leveled spells', () => {
        test('Scorching Ray upcast to a level 4 slot fires five rays, and the card says when that is beyond the level', async () => {
            const fetchMock = stubApi({ ok: true, body: response(20) });
            const user = userEvent.setup();
            render(<BuildSimulator />);
            await user.click(screen.getByRole('button', { name: 'Agonising Warlock 5' }));
            const card = attackCard(1);

            await user.selectOptions(within(card).getByLabelText('Spell'), 'scorching_ray');

            expect(within(card).getByLabelText('Spell slot')).toHaveValue('2');
            expect(card.querySelector('.attack-summary')).toHaveTextContent('+7 to hit · 2d6 fire');
            expect(within(card).getByText('3 rays, each rolls to hit')).toBeInTheDocument();
            expect(within(card).getByText('Level 2 slot')).toBeInTheDocument();
            expect(within(card).queryByText(/full caster/)).toBeNull();

            await user.selectOptions(within(card).getByLabelText('Spell slot'), '4');

            expect(within(card).getByText('5 rays, each rolls to hit')).toBeInTheDocument();
            expect(within(card).getByText('Level 4 slot')).toBeInTheDocument();
            expect(
                within(card).getByText(
                    "A full caster gets level 4 slots at character level 7; this build is level 5. Slots aren't spent here.",
                ),
            ).toBeInTheDocument();
            await runAndSettle(user);
            const step = attackStep(sentRequests(fetchMock)[0].plan.steps[0]);
            expect(step.name).toBe('1. Scorching Ray');
            expect(step.attack_count).toBe(5);
            expect(step.attack.damage.components[0]).toMatchObject({ pool_label: '2d6', damage_type: 'fire' });
        });

        test('named bonuses from gear and effects reach the spell card and the request', async () => {
            const fetchMock = stubApi();
            const user = userEvent.setup();
            render(<BuildSimulator />);
            await user.click(screen.getByRole('button', { name: 'Agonising Warlock 5' }));
            const bonuses = screen.getByRole('region', { name: 'Other bonuses' });
            await user.click(within(bonuses).getByRole('button', { name: '+ Spell attack roll bonus' }));
            const toHit = within(bonuses).getByRole('group', { name: 'Spell attack roll bonus 1' });
            await user.type(within(toHit).getByLabelText('Name (optional)'), 'Arcane Acuity');
            await user.clear(within(toHit).getByLabelText('Flat'));
            await user.type(within(toHit).getByLabelText('Flat'), '3');
            await user.click(within(bonuses).getByRole('button', { name: '+ Extra damage on a spell hit' }));
            const extra = within(bonuses).getByRole('group', { name: 'Extra spell damage 1' });
            await user.type(within(extra).getByLabelText('Name (optional)'), 'Staff of Fire');
            await user.clear(within(extra).getByLabelText('Dice'));
            await user.type(within(extra).getByLabelText('Dice'), '2');
            await user.selectOptions(within(extra).getByLabelText('Die'), 'd6');

            const card = attackCard(1);
            expect(card.querySelector('.attack-summary')).toHaveTextContent('+10 to hit · 1d10 + 4 force + 2d6 fire');
            expect(card.querySelector('.attack-bonuses')).toHaveTextContent(
                'Bonuses: Arcane Acuity +3 to hit · Staff of Fire +2d6 fire',
            );
            await runAndSettle(user);
            const step = attackStep(sentRequests(fetchMock)[0].plan.steps[0]);
            expect(step.attack.attack_bonus.components).toContainEqual({
                source: { kind: 'other', name: 'Arcane Acuity' },
                flat: 3,
                pool_label: null,
            });
            expect(step.attack.damage.components).toContainEqual(
                expect.objectContaining({ source: { kind: 'other', name: 'Staff of Fire' }, pool_label: '2d6' }),
            );
        });

        test("Chromatic Orb's damage type changes its dice", async () => {
            stubApi();
            const user = userEvent.setup();
            render(<BuildSimulator />);
            await user.click(screen.getByRole('button', { name: 'Agonising Warlock 5' }));
            const card = attackCard(1);
            await user.selectOptions(within(card).getByLabelText('Spell'), 'chromatic_orb');

            expect(within(card).getByLabelText('Damage type')).toHaveValue('thunder');
            expect(card.querySelector('.attack-summary')).toHaveTextContent('3d8 thunder');

            await user.selectOptions(within(card).getByLabelText('Damage type'), 'fire');
            await user.selectOptions(within(card).getByLabelText('Spell slot'), '3');

            expect(card.querySelector('.attack-summary')).toHaveTextContent('4d8 fire');
            expect(within(card).getByText(/leave a surface: not modeled/)).toBeInTheDocument();
        });
    });

    describe('save spells from the catalog', () => {
        test('an upcast Fireball forces a save at the spell save DC, with no roll mode', async () => {
            const fetchMock = stubApi({ ok: true, body: response(20) });
            const user = userEvent.setup();
            render(<BuildSimulator />);
            await user.click(screen.getByRole('button', { name: 'Agonising Warlock 5' }));
            const card = attackCard(1);

            await user.selectOptions(within(card).getByLabelText('Spell'), 'fireball');
            await user.selectOptions(within(card).getByLabelText('Spell slot'), '4');

            expect(card.querySelector('.attack-summary')).toHaveTextContent('DC 15 Dexterity save · 9d6 fire');
            expect(within(card).getByText('Half damage on a success')).toBeInTheDocument();
            expect(within(card).getByText('Level 4 slot')).toBeInTheDocument();
            expect(within(card).getByText(/4 m radius: one target is simulated/)).toBeInTheDocument();
            expect(within(card).queryByRole('group', { name: 'Roll for attack 1' })).toBeNull();
            expect(within(card).getByRole('option', { name: 'Fireball (DEX save, fire, 18 m)' })).toBeInTheDocument();
            await runAndSettle(user);

            const [step] = sentRequests(fetchMock)[0].plan.steps;
            expect('save' in step && step.save).toMatchObject({ dc: 15, ability: 'dexterity', on_success: 'half' });
        });

        test("Toll the Dead rolls d12s against a hurt target, d8s at full health", async () => {
            const fetchMock = stubApi({ ok: true, body: response(5) });
            const user = userEvent.setup();
            render(<BuildSimulator />);
            await user.click(screen.getByRole('button', { name: 'Agonising Warlock 5' }));
            const card = attackCard(1);
            await user.selectOptions(within(card).getByLabelText('Spell'), 'toll_the_dead');

            expect(screen.getByLabelText(/The target is already hurt/)).toBeChecked();
            expect(card.querySelector('.attack-summary')).toHaveTextContent('DC 15 Wisdom save · 2d12 necrotic');
            expect(within(card).getByText('No damage on a success')).toBeInTheDocument();

            await user.click(screen.getByLabelText(/The target is already hurt/));

            expect(card.querySelector('.attack-summary')).toHaveTextContent('2d8 necrotic');
            await runAndSettle(user);
            const [step] = sentRequests(fetchMock)[0].plan.steps;
            expect('save' in step && step.save.damage.components[0].pool_label).toBe('2d8');
            expect(screen.getByText(/· a target at full health ·/)).toBeInTheDocument();
        });
    });

    describe("Hex and Hunter's Mark", () => {
        test('Hex adds 1d6 necrotic to each Eldritch Blast beam', async () => {
            const fetchMock = stubApi({ ok: true, body: response(16.5) });
            const user = userEvent.setup();
            render(<BuildSimulator />);
            await user.click(screen.getByRole('button', { name: 'Agonising Warlock 5' }));

            expect(screen.getByRole('radio', { name: 'None' })).toBeChecked();
            await user.click(screen.getByRole('radio', { name: 'Hex' }));

            const card = attackCard(1);
            expect(card.querySelector('.attack-summary')).toHaveTextContent('+7 to hit · 1d10 + 4 force + 1d6 necrotic');
            expect(within(card).getByText('Hex +1d6')).toBeInTheDocument();
            expect(screen.getByText(/each beam or ray\), adds 1d6 necrotic/)).toBeInTheDocument();
            await runAndSettle(user);
            const step = attackStep(sentRequests(fetchMock)[0].plan.steps[0]);
            expect(step.attack_count).toBe(2);
            expect(step.attack.damage.components.map((c) => c.source.name)).toEqual([
                'Eldritch Blast',
                'Agonising Blast',
                'Hex',
            ]);
        });

        test("Hunter's Mark adds to the Rogue's dagger hits, not to spells", async () => {
            stubApi();
            const user = userEvent.setup();
            render(<BuildSimulator />);

            await user.click(screen.getByRole('radio', { name: "Hunter's Mark" }));

            expect(attackCard(1).querySelector('.attack-summary')).toHaveTextContent('1d4 + 5 piercing + 1d6 piercing');
            expect(within(attackCard(2)).getByText("Hunter's Mark +1d6")).toBeInTheDocument();
            await user.click(screen.getByLabelText(/Action Surge/));
            await user.click(screen.getByRole('button', { name: /^\+ Spell\s*Action$/ }));
            expect(within(attackCard(4)).queryByText(/Hunter's Mark/)).toBeNull();
        });
    });

    describe('custom spell attacks', () => {
        test('a custom spell attack sends exactly the numbers typed in', async () => {
            const fetchMock = stubApi({ ok: true, body: response(20) });
            const user = userEvent.setup();
            render(<BuildSimulator />);
            await user.click(screen.getByLabelText(/Action Surge/));
            await user.click(screen.getByRole('button', { name: /^\+ Spell\s*Action$/ }));
            const cast = attackCard(4);

            await user.selectOptions(within(cast).getByLabelText('Spell'), 'custom');

            // It starts from what the card rolled: Fire Bolt at level 4.
            expect(within(cast).getByLabelText('Spell name')).toHaveValue('Custom spell');
            expect(within(cast).getByLabelText('Damage dice')).toHaveValue(1);
            expect(within(cast).getByLabelText('Die')).toHaveValue('d10');
            expect(within(cast).getByLabelText('Damage type')).toHaveValue('fire');
            expect(within(cast).getByLabelText('Attack rolls')).toHaveValue(1);
            expect(within(cast).getByText('Spell attack')).toBeInTheDocument();
            expect(within(cast).getByText(/doesn't grow with level/)).toBeInTheDocument();

            const name = within(cast).getByLabelText('Spell name');
            await user.clear(name);
            await user.type(name, 'Witch Bolt');
            await user.click(within(cast).getByRole('button', { name: 'Increase Damage dice' }));
            await user.selectOptions(within(cast).getByLabelText('Die'), 'd12');
            await user.selectOptions(within(cast).getByLabelText('Damage type'), 'lightning');
            await user.click(within(cast).getByRole('button', { name: 'Increase Attack rolls' }));
            await user.click(within(cast).getByRole('button', { name: 'Increase Attack rolls' }));

            expect(within(cast).getByText('Witch Bolt')).toBeInTheDocument();
            expect(within(cast).getByText('2d12 lightning')).toBeInTheDocument();
            expect(within(cast).getByText('3 attack rolls, each rolls to hit')).toBeInTheDocument();
            expect(screen.getByLabelText('Actions: 2 of 2 used')).toBeInTheDocument();
            await runAndSettle(user);

            const [sent] = sentRequests(fetchMock);
            const step = attackStep(sent.plan.steps[3]);
            expect(step.name).toBe('4. Witch Bolt');
            expect(step.cost).toEqual({ kind: 'action', amount: 1 });
            expect(step.attack_count).toBe(3);
            expect(step.attack.damage.components).toEqual([
                {
                    source: { kind: 'spell', name: 'Witch Bolt' },
                    flat_bonus: 0,
                    pool_label: '2d12',
                    damage_type: 'lightning',
                    dice_modifiers: [],
                },
            ]);

            await user.selectOptions(within(cast).getByLabelText('Spell'), 'bone_chill');
            expect(within(cast).queryByLabelText('Spell name')).toBeNull();
            expect(within(cast).getByText('1d8 necrotic')).toBeInTheDocument();
        });

        test("a custom copy of Eldritch Blast keeps its beams but not Agonising Blast", async () => {
            stubApi();
            const user = userEvent.setup();
            render(<BuildSimulator />);
            await user.click(screen.getByRole('button', { name: 'Agonising Warlock 5' }));
            const cast = attackCard(1);

            await user.selectOptions(within(cast).getByLabelText('Spell'), 'custom');

            expect(within(cast).getByLabelText('Attack rolls')).toHaveValue(2);
            expect(within(cast).getByText('1d10 force')).toBeInTheDocument();
            expect(within(cast).getByText('2 attack rolls, each rolls to hit')).toBeInTheDocument();
            expect(screen.getByLabelText(/Agonising Blast/)).toBeChecked();
        });
    });

    describe('saving-throw spells', () => {
        test('a custom save spell and the target save bonus reach the request', async () => {
            const fetchMock = stubApi({ ok: true, body: response(34.33) });
            const user = userEvent.setup();
            render(<BuildSimulator />);
            await user.click(screen.getByRole('button', { name: 'Agonising Warlock 5' }));
            await user.click(screen.getByLabelText(/Action Surge/));
            await user.click(screen.getByRole('button', { name: /^\+ Spell\s*Action$/ }));
            const cast = attackCard(2);

            await user.selectOptions(within(cast).getByLabelText('Spell'), 'custom_save');

            // It starts from the Eldritch Blast it copied: one roll of 1d10 force.
            expect(within(cast).getByLabelText('Spell name')).toHaveValue('Custom save spell');
            expect(within(cast).getByLabelText('Damage dice')).toHaveValue(1);
            expect(within(cast).getByLabelText('Saving throw')).toHaveValue('dexterity');
            expect(within(cast).getByLabelText('On a successful save')).toHaveValue('half');
            // The target rolls a save, so the card has no roll mode of yours.
            expect(within(cast).queryByRole('group', { name: 'Roll for attack 2' })).toBeNull();
            expect(within(attackCard(1)).getByRole('group', { name: 'Roll for attack 1' })).toBeInTheDocument();

            const name = within(cast).getByLabelText('Spell name');
            await user.clear(name);
            await user.type(name, 'Fireball');
            const dice = within(cast).getByLabelText('Damage dice');
            await user.clear(dice);
            await user.type(dice, '8');
            await user.selectOptions(within(cast).getByLabelText('Die'), 'd6');
            await user.selectOptions(within(cast).getByLabelText('Damage type'), 'fire');
            await user.click(screen.getByRole('button', { name: 'Increase DEX save' }));
            await user.click(screen.getByRole('button', { name: 'Increase DEX save' }));

            expect(within(cast).getByText('Fireball')).toBeInTheDocument();
            expect(cast.querySelector('.attack-summary')).toHaveTextContent('DC 15 Dexterity save · 8d6 fire');
            expect(within(cast).getByText('Saving throw', { selector: '.chip' })).toBeInTheDocument();
            expect(within(cast).getByText('Half damage on a success')).toBeInTheDocument();
            expect(screen.getByLabelText('DEX save')).toHaveValue(2);
            expect(screen.getByLabelText('Actions: 2 of 2 used')).toBeInTheDocument();
            await runAndSettle(user);

            expect(sentRequests(fetchMock)).toEqual([fireballFixture]);
            expect(screen.getByText(/· saves DEX \+2 ·/)).toBeInTheDocument();
        });

        test('what a success does and which save it is change the request', async () => {
            const fetchMock = stubApi({ ok: true, body: response(20) });
            const user = userEvent.setup();
            render(<BuildSimulator />);
            await user.click(screen.getByRole('button', { name: 'Agonising Warlock 5' }));
            await user.click(screen.getByLabelText(/Action Surge/));
            await user.click(screen.getByRole('button', { name: /^\+ Spell\s*Action$/ }));
            const cast = attackCard(2);
            await user.selectOptions(within(cast).getByLabelText('Spell'), 'custom_save');

            await user.selectOptions(within(cast).getByLabelText('Saving throw'), 'wisdom');
            await user.selectOptions(within(cast).getByLabelText('On a successful save'), 'none');
            await user.click(screen.getByRole('button', { name: 'Decrease WIS save' }));

            expect(cast.querySelector('.attack-summary')).toHaveTextContent('DC 15 Wisdom save · 1d10 force');
            expect(within(cast).getByText('No damage on a success')).toBeInTheDocument();
            await runAndSettle(user);
            const [sent] = sentRequests(fetchMock);
            const step = sent.plan.steps[1];
            expect('save' in step && step.save).toMatchObject({ ability: 'wisdom', on_success: 'none', dc: 15 });
            expect(sent.target_saves).toMatchObject({ wisdom: -1, dexterity: 0 });

            await user.selectOptions(within(cast).getByLabelText('Spell'), 'fire_bolt');
            expect(within(cast).queryByLabelText('Saving throw')).toBeNull();
            expect(within(cast).getByText('2d10 fire')).toBeInTheDocument();
            expect(within(cast).getByRole('group', { name: 'Roll for attack 2' })).toBeInTheDocument();
        });
    });

    test('a turn of only saves runs, and shows its saving throw statistics', async () => {
        // What the API answers for a save-only turn: no attack rolls, so no hit or crit chance.
        const saveMetrics = (mean: number) => ({
            ...response(mean).metrics,
            hit_rate: null,
            crit_rate: null,
            miss_rate: null,
            nat1_rate: null,
            failed_save_rate: 0.603,
            mean_damage_per_save: mean,
        });
        const turn = { ...response(22.36), metrics: saveMetrics(22.36) };
        const sweep = (request: AcSweepRequest): Reply => ({
            ok: true,
            body: {
                seed: request.seed,
                rows: request.ac_values.map((ac) => ({ ac, sample_size: request.iterations, metrics: saveMetrics(22.36) })),
            },
        });
        const fetchMock = stubApiWith({ turns: [{ ok: true, body: turn }] });
        fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
            if (url.endsWith('/health')) {
                return { ok: true, status: 200, headers: new Headers(), json: async () => ({ status: 'ok' }) };
            }
            const reply = url.endsWith('/sweep/ac')
                ? sweep(JSON.parse(init?.body as string) as AcSweepRequest)
                : { ok: true, body: turn };
            return { ok: true, status: 200, headers: new Headers(), json: async () => reply.body, text: async () => '' };
        });
        const user = userEvent.setup();
        render(<BuildSimulator />);
        await user.click(screen.getByRole('button', { name: 'Agonising Warlock 5' }));
        await user.selectOptions(within(attackCard(1)).getByLabelText('Spell'), 'custom_save');

        expect(runButton()).toBeEnabled();
        await runAndSettle(user);

        const [sent] = sentRequests(fetchMock);
        expect(sent.plan.steps).toHaveLength(1);
        expect('save' in sent.plan.steps[0]).toBe(true);
        expect(await headline('22.36')).toBeInTheDocument();
        const results = screen.getByRole('region', { name: 'Results' });
        expect(within(results).getByText('Saving throws')).toBeInTheDocument();
        expect(within(results).getByText('60.3%')).toBeInTheDocument();
        expect(within(results).getAllByText('no attack rolls')).toHaveLength(2);
        expect(screen.getByRole('radio', { name: 'Hit %' })).toBeDisabled();
        expect(screen.getByText('60% failed saves')).toBeInTheDocument();
    });

    test("a limit the server enforces shows the server's message, not a status code", async () => {
        stubApi({
            ok: false,
            status: 429,
            headers: { 'Retry-After': '20' },
            body: {
                error: {
                    code: 'rate_limited',
                    message: "You're running simulations faster than the server allows. Try again in 20 seconds.",
                },
            },
        });
        const user = userEvent.setup();
        render(<BuildSimulator />);

        await user.click(runButton());

        expect(
            await screen.findByText(
                "You're running simulations faster than the server allows. Try again in 20 seconds.",
            ),
        ).toBeInTheDocument();
        expect(screen.queryByText(/API request failed/)).toBeNull();
    });

    test('character changes update the attack summaries', async () => {
        stubApi();
        const user = userEvent.setup();
        render(<BuildSimulator />);

        await user.click(screen.getByRole('button', { name: 'Increase Level' }));
        expect(screen.getByText('Prof. +3')).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Decrease Dexterity' }));
        await user.click(screen.getByRole('button', { name: 'Decrease Dexterity' }));
        await user.click(screen.getByLabelText(/Blessed/));

        expect(within(attackCard(1)).getByText('+7 + 1d4')).toBeInTheDocument();
        expect(within(attackCard(1)).getByText('1d4 + 4 piercing')).toBeInTheDocument();
    });

    test('edits all six ability scores; only the attack ability changes the attacks', async () => {
        stubApi();
        const user = userEvent.setup();
        render(<BuildSimulator />);

        const character = screen.getByRole('region', { name: 'Character' });
        for (const [ability, score] of [
            ['Strength', '8'],
            ['Dexterity', '18'],
            ['Constitution', '14'],
            ['Intelligence', '10'],
            ['Wisdom', '12'],
            ['Charisma', '10'],
        ]) {
            expect(within(character).getByLabelText(ability)).toHaveValue(Number(score));
        }
        expect(within(character).getByText(/Your weapon attacks use Dexterity\./)).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Increase Wisdom' }));
        expect(within(character).getByLabelText('Wisdom')).toHaveValue(13);
        expect(within(attackCard(1)).getByText('1d4 + 5 piercing')).toBeInTheDocument();
    });

    test('the target AC goes from 1 to 36, by stepper or slider', async () => {
        const fetchMock = stubApi({ ok: true, body: response(3.5) });
        const user = userEvent.setup();
        render(<BuildSimulator />);

        fireEvent.change(screen.getByLabelText('Armour Class slider'), { target: { value: '35' } });
        expect(screen.getByLabelText('Armour Class')).toHaveValue(35);
        await user.click(screen.getByRole('button', { name: 'Increase Armour Class' }));
        expect(screen.getByLabelText('Armour Class slider')).toHaveValue('36');
        expect(screen.getByRole('button', { name: 'Increase Armour Class' })).toBeDisabled();

        await user.click(runButton());
        await waitFor(() => {
            expect(sentRequests(fetchMock)).toHaveLength(1);
        });
        expect(sentRequests(fetchMock)[0].target_ac).toBe(36);
    });

    test('the target resists, is vulnerable to or is immune to damage types, and A runs against it too', async () => {
        const fetchMock = stubApi(
            { ok: true, body: response(16.21) },
            { ok: true, body: response(10.5) },
            { ok: true, body: response(8.1) },
        );
        const user = userEvent.setup();
        render(<BuildSimulator />);
        await runAndSettle(user);
        await user.click(screen.getByRole('button', { name: 'Pin as A' }));
        expect(screen.getByText('None yet.')).toBeInTheDocument();

        const add = () => user.click(screen.getByRole('button', { name: /^\+ Add damage type/ }));
        await add();
        await user.selectOptions(screen.getByLabelText('Damage type'), 'piercing');
        await add();
        const [first, second] = screen.getAllByLabelText('Damage type');
        expect(second).toHaveValue('slashing');
        await user.selectOptions(screen.getAllByLabelText('Takes')[1], 'immune');
        // A type another row has isn't offered again, in either direction.
        expect(within(first).queryByRole('option', { name: 'Slashing' })).toBeNull();
        expect(within(first).getByRole('option', { name: 'Piercing' })).toBeInTheDocument();
        expect(within(second).queryByRole('option', { name: 'Piercing' })).toBeNull();
        expect(within(second).getAllByRole('option')).toHaveLength(12);

        await runAndSettle(user);

        const defenses = { resistances: ['piercing'], vulnerabilities: [], immunities: ['slashing'] };
        const [, run, rerunA] = sentRequests(fetchMock);
        expect(run.target_defenses).toEqual(defenses);
        expect(rerunA).toEqual({ ...fixture, target_defenses: defenses });
        const sweeps = sentSweeps(fetchMock);
        expect(sweeps[sweeps.length - 1].target_defenses).toEqual(defenses);
        expect(
            screen.getByText(
                'Thief Rogue 4 vs AC 16 · resists piercing; immune to slashing · 10,000 turns · seed 42 · ' +
                    '± is the 95% margin from dice luck',
            ),
        ).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Remove the slashing immunity' }));
        expect(screen.getAllByLabelText('Damage type')).toHaveLength(1);
    });

    test('blocks a run with an invalid seed', async () => {
        const fetchMock = stubApi();
        const user = userEvent.setup();
        render(<BuildSimulator />);

        await user.clear(screen.getByLabelText('Seed'));
        await user.type(screen.getByLabelText('Seed'), '4.2');

        expect(
            screen.getByText('Seed must be a whole number, or blank for a random run.'),
        ).toBeInTheDocument();
        expect(runButton()).toBeDisabled();
        expect(sentRequests(fetchMock)).toEqual([]);
    });

    test('shows the API error when a run fails', async () => {
        stubApi({ ok: false, body: '{"error":{"code":"invalid_input","message":"Unsupported die: d7"}}' });
        const user = userEvent.setup();
        render(<BuildSimulator />);

        await user.click(runButton());

        await waitFor(() => {
            expect(screen.getByRole('alert')).toHaveTextContent('Unsupported die: d7');
        });
        expect(screen.getByText('Run a simulation to see your damage per turn.')).toBeInTheDocument();
    });

    describe('comparing with a pinned build A', () => {
        test('compares B with A, and reruns A only when the conditions change', async () => {
            const fetchMock = stubApi(
                { ok: true, body: response(16.21) },
                { ok: true, body: response(9.07) },
                { ok: true, body: response(8.5) },
                { ok: true, body: response(14) },
            );
            const user = userEvent.setup();
            render(<BuildSimulator />);
            await runAndSettle(user);
            await user.click(screen.getByRole('button', { name: 'Pin as A' }));
            await user.click(screen.getByRole('button', { name: 'Champion Fighter 4' }));

            await runAndSettle(user);

            expect(await headline('9.07')).toBeInTheDocument();
            expect(screen.getByText('−7.14 vs A (Thief Rogue 4: 16.21)')).toBeInTheDocument();
            expect(within(chartReadout()).getByText('A 16.21 (−7.14)')).toBeInTheDocument();
            expect(sentRequests(fetchMock)).toHaveLength(2);
            expect(sentSweeps(fetchMock)).toHaveLength(2);

            await user.click(screen.getByRole('button', { name: 'Increase Armour Class' }));
            await runAndSettle(user);

            expect(await headline('8.50')).toBeInTheDocument();
            expect(screen.getByText('−5.50 vs A (Thief Rogue 4: 14.00)')).toBeInTheDocument();
            const [, , fighter, rogue] = sentRequests(fetchMock);
            expect(fighter.target_ac).toBe(17);
            expect(rogue).toEqual({ ...fixture, target_ac: 17 });
            const sweeps = sentSweeps(fetchMock);
            expect(sweeps).toHaveLength(4);
            expect(sweeps[3].plan).toEqual(fixture.plan);
            expect(sweeps[3].ac_values).not.toContain(17);
        });

        test('unpinning goes back to comparing with the previous run', async () => {
            stubApi({ ok: true, body: response(16.21) }, { ok: true, body: response(9.07) });
            const user = userEvent.setup();
            render(<BuildSimulator />);
            await runAndSettle(user);
            await user.click(screen.getByRole('button', { name: 'Pin as A' }));
            await user.click(screen.getByRole('button', { name: 'Champion Fighter 4' }));
            await runAndSettle(user);

            await user.click(screen.getByRole('button', { name: 'Unpin' }));

            expect(
                screen.getByText('−7.14 vs previous run (Thief Rogue 4: 16.21 at AC 16)'),
            ).toBeInTheDocument();
            expect(screen.getByRole('button', { name: 'Pin as A' })).toBeEnabled();
        });

        test('swapping edits A and pins B, without rerunning either', async () => {
            const fetchMock = stubApi(
                { ok: true, body: response(16.21) },
                { ok: true, body: response(9.07) },
                { ok: true, body: response(16.21) },
            );
            const user = userEvent.setup();
            render(<BuildSimulator />);
            await runAndSettle(user);
            await user.click(screen.getByRole('button', { name: 'Pin as A' }));
            await user.click(screen.getByRole('button', { name: 'Champion Fighter 4' }));
            await runAndSettle(user);

            await user.click(screen.getByRole('button', { name: 'Swap with A' }));

            expect(screen.getByLabelText('Name')).toHaveValue('Thief Rogue 4');
            expect(await headline('16.21')).toBeInTheDocument();
            expect(screen.getByText('+7.14 vs A (Champion Fighter 4: 9.07)')).toBeInTheDocument();

            await runAndSettle(user);
            expect(sentRequests(fetchMock)).toHaveLength(3);
            expect(sentRequests(fetchMock)[2]).toEqual(fixture);
        });

        test("a failed rerun of A keeps B's results and says why", async () => {
            stubApi(
                { ok: true, body: response(16.21) },
                { ok: true, body: response(15) },
                { ok: false, body: 'A exploded' },
            );
            const user = userEvent.setup();
            render(<BuildSimulator />);
            await runAndSettle(user);
            await user.click(screen.getByRole('button', { name: 'Pin as A' }));
            await user.click(screen.getByRole('button', { name: 'Increase Armour Class' }));

            await runAndSettle(user);

            expect(await headline('15.00')).toBeInTheDocument();
            expect(
                screen.getByText("Couldn't run A (Thief Rogue 4): API request failed (422): A exploded"),
            ).toBeInTheDocument();
            expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        });
    });

    describe('keeping your work across reloads', () => {
        test('restores the build, target, settings, pinned A and saved builds', async () => {
            stubApi({ ok: true, body: response(16.21) });
            const user = userEvent.setup();
            const { unmount } = render(<BuildSimulator />);
            await user.clear(screen.getByLabelText('Name'));
            await user.type(screen.getByLabelText('Name'), 'My Rogue');
            await user.click(screen.getByRole('button', { name: 'Increase Armour Class' }));
            await user.selectOptions(screen.getByLabelText('Precision'), '1000');
            await runAndSettle(user);
            await user.click(screen.getByRole('button', { name: 'Pin as A' }));
            await user.click(screen.getByRole('button', { name: 'Save build' }));
            unmount();

            render(<BuildSimulator />);

            expect(screen.getByLabelText('Name')).toHaveValue('My Rogue');
            expect(screen.getByLabelText('Armour Class')).toHaveValue(17);
            expect(screen.getByLabelText('Precision')).toHaveValue('1000');
            expect(screen.getByText('A: My Rogue', { selector: 'strong' })).toBeInTheDocument();
            const yourBuilds = screen.getByRole('group', { name: 'Your builds' });
            expect(within(yourBuilds).getByRole('button', { name: 'My Rogue' })).toHaveAttribute(
                'aria-current',
                'true',
            );
            expect(screen.getByText('Run a simulation to see your damage per turn.')).toBeInTheDocument();
        });

        test('loads a saved build into the editor, and forgets a deleted one', async () => {
            stubApi();
            vi.spyOn(window, 'confirm').mockReturnValue(true);
            const user = userEvent.setup();
            const { unmount } = render(<BuildSimulator />);
            await user.click(screen.getByRole('button', { name: 'Save build' }));
            await user.click(screen.getByRole('button', { name: 'Champion Fighter 4' }));
            const yourBuilds = () => screen.getByRole('group', { name: 'Your builds' });

            await user.click(within(yourBuilds()).getByRole('button', { name: 'Thief Rogue 4' }));
            expect(screen.getByLabelText('Name')).toHaveValue('Thief Rogue 4');
            expect(attackCards()).toHaveLength(3);

            await user.click(screen.getByRole('button', { name: 'Delete Thief Rogue 4' }));
            unmount();
            render(<BuildSimulator />);
            expect(within(yourBuilds()).getByText('none yet')).toBeInTheDocument();
        });

        test('keeps unreadable saved data aside, explains, and starts from the defaults', async () => {
            stubApi();
            localStorage.setItem('bg3-simulator', '{"version": 1, "build": ');

            render(<BuildSimulator />);

            expect(
                screen.getByText(/^Part of your saved data couldn't be read/, { selector: '.storage-notice' }),
            ).toBeInTheDocument();
            expect(localStorage.getItem('bg3-simulator.unreadable')).toBe('{"version": 1, "build": ');
            expect(screen.getByLabelText('Name')).toHaveValue('Thief Rogue 4');
            expect(JSON.parse(localStorage.getItem('bg3-simulator') as string).version).toBe(1);
        });

        test('says so when the browser refuses to save', () => {
            stubApi();
            vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
                throw new Error('quota exceeded');
            });

            render(<BuildSimulator />);

            expect(
                screen.getByText(/^Couldn't save your builds in this browser: quota exceeded/, {
                    selector: '.storage-notice',
                }),
            ).toBeInTheDocument();
        });
    });

    describe('downloading a report', () => {
        /** Capture downloads: the file name and the HTML of each. */
        function captureDownloads() {
            const files: { name: string; blob: Blob }[] = [];
            const blobs = new Map<string, Blob>();
            vi.stubGlobal('URL', {
                ...URL,
                createObjectURL: (blob: Blob) => {
                    blobs.set(`blob:${blobs.size}`, blob);
                    return `blob:${blobs.size - 1}`;
                },
                revokeObjectURL: vi.fn(),
            });
            vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
                files.push({ name: this.download, blob: blobs.get(this.getAttribute('href') ?? '') as Blob });
            });
            return files;
        }

        test('saves the latest run and A as one HTML file', async () => {
            stubApi({ ok: true, body: response(16.21) }, { ok: true, body: response(9.07) });
            const files = captureDownloads();
            const user = userEvent.setup();
            render(<BuildSimulator />);
            await runAndSettle(user);
            await user.click(screen.getByRole('button', { name: 'Pin as A' }));
            await user.click(screen.getByRole('button', { name: 'Champion Fighter 4' }));
            await runAndSettle(user);

            await user.click(screen.getByRole('button', { name: 'Download report' }));

            await waitFor(() => expect(files).toHaveLength(1));
            expect(files[0].name).toMatch(
                /^bg3-report-champion-fighter-4-vs-thief-rogue-4-ac16-\d{4}-\d{2}-\d{2}-\d{4}\.html$/,
            );
            const doc = new DOMParser().parseFromString(await blobText(files[0].blob), 'text/html');
            // A parsed document has no window, which jest-dom's matchers need.
            expect(doc.querySelector('h1')?.textContent).toBe('Champion Fighter 4');
            expect(doc.querySelector('.delta')?.textContent).toBe('−7.14 vs A (Thief Rogue 4: 16.21)');
            expect(doc.querySelectorAll('.report-stat-chart')).toHaveLength(8);
            expect(doc.querySelector('section[aria-label="A: Thief Rogue 4"]')).not.toBeNull();
            expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        });

        test('says why a report could not be saved', async () => {
            stubApi({ ok: true, body: response(16.21) });
            vi.stubGlobal('URL', {
                ...URL,
                createObjectURL: () => {
                    throw new Error('Blobs are disabled');
                },
            });
            const user = userEvent.setup();
            render(<BuildSimulator />);
            await runAndSettle(user);

            await user.click(screen.getByRole('button', { name: 'Download report' }));

            expect(await screen.findByRole('alert')).toHaveTextContent(
                "Couldn't save the report: Blobs are disabled",
            );
        });
    });
});
