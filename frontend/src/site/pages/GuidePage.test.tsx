import { render, screen, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import type { AttackStepRequest, DamageComponentRequest, TurnStepRequest } from '../../api/types';
import { buildRequest } from '../../features/build/compile';
import { StatGrid, formatPercent, formatTurnDamage } from '../../features/build/components/ResultsPanel';
import fixture from '../../features/build/fixtures/thief-rogue-4.request.json';
import { DEFAULT_RUN_SETTINGS, DEFAULT_SCENARIO } from '../../features/build/model';
import { THIEF_ROGUE } from '../../features/build/presets';
import { meanMargin } from '../../features/build/runs';
import { GUIDE_EXAMPLE, SHOWCASE } from '../showcase';
import { GuidePage, RESULT_TERMS } from './GuidePage';

const { metrics } = GUIDE_EXAMPLE.response;

function attackSteps(steps: TurnStepRequest[]): AttackStepRequest[] {
    return steps.map((step) => {
        if (!('attack' in step)) {
            throw new Error(`${step.name} makes no attack roll`);
        }
        return step;
    });
}

const flatTotal = (components: { flat?: number; flat_bonus?: number }[]) =>
    components.reduce((sum, component) => sum + (component.flat ?? component.flat_bonus ?? 0), 0);
const dice = (components: DamageComponentRequest[]) =>
    components.flatMap((component) => (component.pool_label === null ? [] : [component.pool_label]));

describe('the Guide', () => {
    test('its table of contents lists every section, in page order, and links to each', () => {
        render(<GuidePage />);
        const links = within(screen.getByRole('navigation', { name: 'On this page' })).getAllByRole('link');
        const headings = screen.getAllByRole('heading', { level: 2 });

        expect(links.map((link) => link.textContent)).toEqual(headings.map((heading) => heading.textContent));
        for (const [index, link] of links.entries()) {
            const section = document.getElementById(link.getAttribute('href')?.slice(1) ?? '');
            expect(section).toContainElement(headings[index]);
        }
    });

    test('explains every statistic the results show, in their order', () => {
        render(<StatGrid metrics={metrics} />);
        const tiles = [...screen.getByLabelText('Turn statistics').querySelectorAll('dt')].map(
            (term) => term.textContent,
        );

        expect(RESULT_TERMS.map(([term]) => term)).toEqual(tiles);
    });
});

describe("the Guide's example", () => {
    test('is the Thief Rogue against AC 13, and its link opens exactly that', () => {
        render(<GuidePage />);

        expect(GUIDE_EXAMPLE.preset).toBe(THIEF_ROGUE);
        expect(GUIDE_EXAMPLE.targetAc).toBe(13);
        expect(screen.getByRole('link', { name: 'Open this example' })).toHaveAttribute(
            'href',
            '/simulator?example=thief-rogue-4&ac=13',
        );
    });

    test('states build facts that hold for the build the link opens', () => {
        const scenario = { ...DEFAULT_SCENARIO, targetAc: GUIDE_EXAMPLE.targetAc };
        const request = buildRequest(THIEF_ROGUE.build, scenario, DEFAULT_RUN_SETTINGS);
        // The stored run's request (scripts/showcase.py), so its numbers are this build's.
        expect(request).toEqual({ ...fixture, target_ac: 13 });

        const [main, ...offHand] = attackSteps(request.plan.steps);
        const steps = [main, ...offHand];
        // Fast Hands: two bonus actions, so one main-hand and two off-hand attacks.
        expect(request.budget_spec).toEqual({ actions: 1, bonus_actions: 2 });
        expect(steps.map((step) => step.cost.kind)).toEqual(['action', 'bonus_action', 'bonus_action']);
        // +7 to hit: DEX +4, proficiency +2, the enchantment +1.
        for (const step of steps) {
            expect(flatTotal(step.attack.attack_bonus.components)).toBe(7);
            expect(step.attack.crit_min).toBe(20);
            expect(step.attack.once_per_turn_damage.map((rider) => [rider.source.name, rider.pool_label])).toEqual([
                ['Sneak Attack', '2d6'],
            ]);
        }
        // 1d4 + 5 in the main hand; 1d4 + 1 in the off hand, without DEX.
        expect([dice(main.attack.damage.components), flatTotal(main.attack.damage.components)]).toEqual([['1d4'], 5]);
        for (const step of offHand) {
            expect([dice(step.attack.damage.components), flatTotal(step.attack.damage.components)]).toEqual([
                ['1d4'],
                1,
            ]);
        }
        // Hits on 6+ against AC 13: 15 sides of 20.
        const needed = GUIDE_EXAMPLE.targetAc - 7;
        expect([needed, (21 - needed) / 20]).toEqual([6, 0.75]);

        render(<GuidePage />);
        const example = document.getElementById('example') as HTMLElement;
        for (const fact of ['+7 to hit', '1d4 + 5', '1d4 + 1', '2d6', 'three attacks in all', '6 or more', '75%']) {
            expect(example).toHaveTextContent(fact);
        }
    });

    test('quotes the stored run, formatted as the results show it', () => {
        render(<GuidePage />);
        const example = document.getElementById('example') as HTMLElement;
        const margin = meanMargin(GUIDE_EXAMPLE.response)?.toFixed(2);
        const sneakAttack = GUIDE_EXAMPLE.response.damage_by_source.find((row) => row.name === 'Sneak Attack');
        const atDefaultTarget = SHOWCASE.find((other) => other.preset.id === GUIDE_EXAMPLE.preset.id);

        const results = within(example).getByRole('figure');
        expect(results.querySelector('.headline-value')).toHaveTextContent(metrics.mean_damage.toFixed(2));
        expect(results).toHaveTextContent('Thief Rogue 4 vs AC 13 · 10,000 turns · seed 42');
        expect(within(results).getByText('Typical turn').closest('div')).toHaveTextContent(
            formatTurnDamage(metrics.median_damage),
        );
        expect(within(results).getByText('Sneak Attack')).toBeInTheDocument();

        for (const sentence of [
            `On average the Rogue deals ${metrics.mean_damage.toFixed(2)} damage per turn, give or take ${margin}.`,
            `A typical turn deals ${formatTurnDamage(metrics.median_damage)}, and 1 turn in 10 deals ` +
                `${formatTurnDamage(metrics.p90_damage)} or more. ` +
                `The best of the 10,000 turns dealt ${metrics.max_damage}.`,
            `Only ${formatPercent(metrics.zero_damage_rate)} of turns deal nothing`,
            `The hit chance is ${formatPercent(metrics.hit_rate)}, close to the 75% the dice promise. ` +
                `The crit chance is ${formatPercent(metrics.crit_rate)}`,
            `Sneak Attack adds ${sneakAttack?.mean_damage.toFixed(2)} of the average on its own.`,
            `Against AC 16, the simulator's default target, the same build averages ` +
                `${atDefaultTarget?.meanDamage.toFixed(2)}.`,
        ]) {
            expect(example).toHaveTextContent(sentence);
        }
    });
});
