import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';

import type { TurnSimulationRequest, TurnSimulationResponse } from '../../../api/types';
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
        },
        damage_by_source: [
            { kind: 'class_feature', name: 'Sneak Attack', mean_damage: 7.14 },
            { kind: 'attribute', name: 'Dexterity', mean_damage: 2.2 },
        ],
    };
}

type Reply = { ok: boolean; body: unknown };

/** Stub fetch: /health answers ok, each turn simulation gets the next reply. */
function stubApi(...replies: Reply[]) {
    const queue = [...replies];
    const fetchMock = vi.fn(async (url: string) => {
        if (url.endsWith('/health')) {
            return { ok: true, status: 200, json: async () => ({ status: 'ok' }) };
        }
        const reply = queue.shift() ?? { ok: false, body: 'no reply queued' };
        return {
            ok: reply.ok,
            status: reply.ok ? 200 : 422,
            json: async () => reply.body,
            text: async () => (typeof reply.body === 'string' ? reply.body : JSON.stringify(reply.body)),
        };
    });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
}

function sentRequests(fetchMock: ReturnType<typeof stubApi>): TurnSimulationRequest[] {
    return fetchMock.mock.calls
        .filter(([url]) => url.endsWith('/simulations/turns'))
        .map((call) => {
            const init = (call as unknown as [string, RequestInit])[1];
            return JSON.parse(init.body as string) as TurnSimulationRequest;
        });
}

const turnPanel = () => screen.getByRole('region', { name: 'Your turn' });
const attackCards = () => within(turnPanel()).queryAllByRole('listitem', { name: /^Attack \d+$/ });
const attackCard = (n: number) => within(turnPanel()).getByRole('listitem', { name: `Attack ${n}` });
const runButton = () => screen.getByRole('button', { name: 'Run simulation' });

describe('BuildSimulator', () => {
    test('starts from the Thief Rogue example and explains each attack', async () => {
        stubApi();
        render(<BuildSimulator />);

        expect(await screen.findByText('Backend connected')).toBeInTheDocument();
        expect(attackCards()).toHaveLength(3);
        const main = attackCard(1);
        expect(within(main).getByText('Main hand: Dagger +1')).toBeInTheDocument();
        expect(within(main).getByText('1d4 + 5 piercing')).toBeInTheDocument();
        expect(within(main).getByText('Sneak Attack 2d6 if first to hit')).toBeInTheDocument();
        expect(within(attackCard(2)).getByText('1d4 + 1 piercing')).toBeInTheDocument();
        expect(within(attackCard(2)).getByText('Bonus action')).toBeInTheDocument();
        expect(screen.getByLabelText('Action attacks: 1 of 1 used')).toBeInTheDocument();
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

        expect(await screen.findByText('16.21')).toBeInTheDocument();
        expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'nearest' });
        expect(screen.getByText('Thief Rogue 4 vs AC 16 · 10,000 turns · seed 42')).toBeInTheDocument();
        const breakdown = screen.getByText('Where the damage comes from').nextElementSibling as HTMLElement;
        expect(within(breakdown).getByText('Sneak Attack')).toBeInTheDocument();
        expect(within(breakdown).getByText('7.14')).toBeInTheDocument();
        expect(sentRequests(fetchMock)).toEqual([fixture]);

        await user.click(screen.getByLabelText(/An ally is next to the target/));
        await user.click(runButton());

        expect(await screen.findByText('9.07')).toBeInTheDocument();
        expect(
            screen.getByText('−7.14 vs previous run (Thief Rogue 4: 16.21 at AC 16)'),
        ).toBeInTheDocument();
        const second = sentRequests(fetchMock)[1];
        expect(second.plan.steps.every((s) => s.attack.once_per_turn_damage.length === 0)).toBe(true);
        delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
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
        await user.click(within(main).getByRole('radio', { name: 'Advantage' }));
        expect(within(attackCard(1)).getByText('Sneak Attack 2d6 if first to hit')).toBeInTheDocument();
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
        expect(screen.getByLabelText('Action attacks: 2 of 2 used')).toBeInTheDocument();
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
        expect(within(character).getByText(/Your attacks use Dexterity\./)).toBeInTheDocument();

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
});
