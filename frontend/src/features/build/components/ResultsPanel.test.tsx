import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { expect, test, vi } from 'vitest';

import type { TurnMetrics, TurnSimulationRequest, TurnSimulationResponse } from '../../../api/types';
import type { AcChartData } from '../acChart';
import fixture from '../fixtures/thief-rogue-4.request.json';
import { CHAMPION_FIGHTER, THIEF_ROGUE } from '../presets';
import type { Baseline, RunRecord } from '../runs';
import { ResultsPanel } from './ResultsPanel';

function metrics(mean: number, hitRate = 0.65): TurnMetrics {
    return {
        mean_damage: mean,
        stddev_damage: 1,
        median_damage: 8.5,
        p90_damage: 14,
        p95_damage: 16,
        max_damage: 20,
        total_damage: mean * 1_000,
        zero_damage_rate: 0.1,
        hit_rate: hitRate,
        crit_rate: 0.05,
        miss_rate: 1 - hitRate,
        nat1_rate: 0.05,
        failed_save_rate: null,
        mean_damage_per_save: null,
    };
}

function record(mean: number, overrides: Partial<RunRecord> = {}): RunRecord {
    const response: TurnSimulationResponse = {
        sample_size: 1_000,
        seed: null,
        metrics: metrics(mean),
        damage_by_source: [],
    };
    return {
        id: 1,
        build: CHAMPION_FIGHTER.build,
        request: fixture as TurnSimulationRequest,
        response,
        label: 'Fighter',
        targetAc: 15,
        allyNextToTarget: true,
        targetHurt: true,
        seed: null,
        chart: { status: 'loading' },
        ...overrides,
    };
}

/** A ready chart at ACs 14-16, with damage falling by 1 per AC. */
function chartOf(mean: number, hitRate = 0.6): AcChartData {
    return {
        status: 'ready',
        turnsPerAc: 1_000,
        points: [14, 15, 16].map((ac) => ({
            ac,
            sampleSize: 1_000,
            metrics: metrics(mean - (ac - 15), hitRate),
        })),
    };
}

type Props = ComponentProps<typeof ResultsPanel>;

function panel(props: Partial<Props>) {
    const handlers = { onPin: vi.fn(), onUnpin: vi.fn(), onSwap: vi.fn(), onDownload: vi.fn() };
    const all: Props = {
        latest: null,
        previous: null,
        baseline: null,
        busy: false,
        downloadError: null,
        ...handlers,
        ...props,
    };
    return { ...render(<ResultsPanel {...all} />), ...handlers, all };
}

describe('the statistics under the headline', () => {
    const tiles = (label: string) =>
        [...document.querySelectorAll(`dl[aria-label="${label}"] .stat`)].map((tile) => tile.textContent);

    test('without saves, there is no saving throw group', () => {
        panel({ latest: record(9.07) });

        expect(screen.queryByText('Saving throws')).toBeNull();
        expect(tiles('Turn statistics')).toContain('Hit chance65.0%per attack');
    });

    test('saves get their own group, and a turn without attack rolls has no hit chance', () => {
        const saved = record(22.36);
        saved.response = {
            ...saved.response,
            metrics: {
                ...saved.response.metrics,
                hit_rate: null,
                crit_rate: null,
                miss_rate: null,
                nat1_rate: null,
                failed_save_rate: 0.60288,
                mean_damage_per_save: 22.36398,
            },
        };

        panel({ latest: saved });

        expect(screen.getByText('Saving throws')).toBeInTheDocument();
        expect(tiles('Saving throw statistics')).toEqual([
            'Failed saves60.3%per save, the same at every AC',
            'Damage per save22.36after halving and resistances',
        ]);
        expect(tiles('Turn statistics').slice(4)).toEqual([
            'Hit chance–no attack rolls',
            'Crit chance–no attack rolls',
        ]);
    });
});

test("the run line and breakdown show the target's defenses and what they changed", () => {
    const run = record(9.07, {
        request: {
            ...(fixture as TurnSimulationRequest),
            target_defenses: { resistances: ['piercing'], vulnerabilities: ['fire'], immunities: [] },
        },
        response: {
            sample_size: 1_000,
            seed: null,
            metrics: metrics(9.07),
            // As the API sorts them: by damage.
            damage_by_source: [
                { kind: 'class_feature', name: 'Sneak Attack', mean_damage: 7.1 },
                { kind: 'condition', name: 'Vulnerability: fire', mean_damage: 2.5 },
                { kind: 'item', name: 'Flaming', mean_damage: 2.5 },
                { kind: 'condition', name: 'Resistance: piercing', mean_damage: -3.03 },
            ],
        },
    });

    panel({ latest: run });

    expect(
        screen.getByText('Fighter vs AC 15 · resists piercing; vulnerable to fire · 1,000 turns · random seed', {
            exact: false,
        }),
    ).toBeInTheDocument();
    // Sources first, then what the defenses changed.
    const rows = screen.getAllByRole('listitem').filter((li) => li.closest('.breakdown'));
    expect(rows.map((li) => li.textContent)).toEqual([
        'Sneak Attack7.10',
        'Flaming2.50',
        'Vulnerability: fire+2.50',
        'Resistance: piercing−3.03',
    ]);
    expect(rows.map((li) => li.className)).toEqual([
        '',
        '',
        'breakdown-defense',
        'breakdown-defense breakdown-loss',
    ]);
    // Bars scale by size, whatever the sign.
    const bar = (li: HTMLElement) => (li.querySelector('.breakdown-bar span') as HTMLElement).style.width;
    expect(rows.map(bar)).toEqual(['100%', `${(2.5 / 7.1) * 100}%`, `${(2.5 / 7.1) * 100}%`, `${(3.03 / 7.1) * 100}%`]);
});

const pinnedRogue = (overrides: Partial<Baseline> = {}): Baseline => ({
    build: THIEF_ROGUE.build,
    record: record(16.21, { id: 5, build: THIEF_ROGUE.build, label: 'Thief Rogue 4' }),
    error: null,
    ...overrides,
});

test('shows the headline, stats and run context', () => {
    panel({ latest: record(9.5) });

    expect(screen.getByText('9.50')).toBeInTheDocument();
    expect(
        screen.getByText('Fighter vs AC 15 · 1,000 turns · random seed · ± is the 95% margin from dice luck'),
    ).toBeInTheDocument();
    expect(screen.getByText('8.5')).toBeInTheDocument();
    expect(screen.getByText('65.0%')).toBeInTheDocument();
    expect(screen.queryByText('Where the damage comes from')).not.toBeInTheDocument();
    expect(screen.queryByText(/vs previous run/)).not.toBeInTheDocument();
});

test('shows the 95% margin of the average, which shrinks with more turns', () => {
    // 1.96 × a standard deviation of 1 / √1,000 = 0.062
    const { rerender, all } = panel({ latest: record(9.5) });
    expect(screen.getByText('±0.06')).toHaveAttribute(
        'title',
        'With 1,000 turns, the true average is very likely (95%) within 0.06 of this. ' +
            'More turns make the margin smaller.',
    );

    const once = record(9.5);
    once.response = { ...once.response, sample_size: 1 };
    rerender(<ResultsPanel {...all} latest={once} />);
    expect(screen.queryByText(/^±/)).not.toBeInTheDocument();
    expect(screen.queryByText(/95% margin/)).not.toBeInTheDocument();
});

test.each([
    [12, 'delta-up', '+2.50 vs previous run (Fighter: 9.50 at AC 15)'],
    [7, 'delta-down', '−2.50 vs previous run (Fighter: 9.50 at AC 15)'],
    [9.5, 'delta-same', '±0.00 vs previous run (Fighter: 9.50 at AC 15)'],
])('compares a mean of %s with the previous run', (mean, className, text) => {
    panel({ latest: record(mean), previous: record(9.5) });

    expect(screen.getByText(text)).toHaveClass(className);
});

test('charts damage vs AC under the stats, with the previous run when it has a chart', () => {
    const { container, rerender, all } = panel({ latest: record(9.5), previous: record(8, { id: 0 }) });
    expect(screen.getByText('Damage vs AC')).toBeInTheDocument();
    expect(screen.getByText('Charting damage against other ACs…')).toBeInTheDocument();

    rerender(
        <ResultsPanel
            {...all}
            latest={record(9.5, { id: 2, chart: chartOf(9.5) })}
            previous={record(8, { id: 1, chart: chartOf(8) })}
        />,
    );
    expect(screen.getByRole('slider', { name: 'Damage vs AC' })).toHaveAttribute('aria-valuenow', '15');
    expect(screen.getByText('Previous run 8.00 (+1.50)')).toBeInTheDocument();
    expect(container.querySelector('.chart-line-previous')).not.toBeNull();
});

test('the tabs under the chart switch the plotted statistic, and it stays for the next run', async () => {
    const user = userEvent.setup();
    const { rerender, all } = panel({ latest: record(9.5, { chart: chartOf(9.5, 0.65) }) });

    await user.click(screen.getByRole('radio', { name: 'Hit %' }));

    expect(screen.getByRole('heading', { name: 'Hit chance vs AC' })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Hit chance vs AC' })).toHaveAttribute(
        'aria-valuetext',
        'AC 15: 65.0% hit chance',
    );

    rerender(<ResultsPanel {...all} latest={record(8, { id: 2, chart: chartOf(8, 0.5) })} />);
    expect(screen.getByRole('radio', { name: 'Hit %' })).toBeChecked();
    expect(screen.getByRole('slider', { name: 'Hit chance vs AC' })).toHaveAttribute(
        'aria-valuetext',
        'AC 15: 50.0% hit chance',
    );

    await user.click(screen.getByRole('radio', { name: 'p95' }));
    expect(screen.getByRole('slider', { name: 'p95 damage vs AC' })).toHaveAttribute(
        'aria-valuetext',
        'AC 15: 16 p95 damage',
    );
});

test('offers to pin the latest run as A', async () => {
    const user = userEvent.setup();
    const { onPin } = panel({ latest: record(9.5) });

    await user.click(screen.getByRole('button', { name: 'Pin as A' }));

    expect(onPin).toHaveBeenCalledOnce();
});

test('compares with a pinned A instead of the previous run', async () => {
    const user = userEvent.setup();
    const baseline = pinnedRogue();
    baseline.record = { ...(baseline.record as RunRecord), chart: chartOf(16.21) };
    const { container, onSwap, onUnpin } = panel({
        latest: record(9.07, { chart: chartOf(9.07) }),
        previous: record(8),
        baseline,
    });

    expect(screen.getByText('−7.14 vs A (Thief Rogue 4: 16.21)')).toHaveClass('delta-down');
    expect(screen.queryByText(/vs previous run/)).not.toBeInTheDocument();
    expect(screen.getByText('A: Thief Rogue 4', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByText('A 16.21 (−7.14)')).toBeInTheDocument();
    expect(container.querySelector('.chart-line-previous')).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Pin as A' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Swap with A' }));
    await user.click(screen.getByRole('button', { name: 'Unpin' }));
    expect(onSwap).toHaveBeenCalledOnce();
    expect(onUnpin).toHaveBeenCalledOnce();
});

test('says when A is still running or could not run', () => {
    const { rerender, all } = panel({ latest: record(9.07), baseline: pinnedRogue({ record: null }) });
    expect(screen.getByText('Running A (Thief Rogue 4)…')).toBeInTheDocument();

    rerender(<ResultsPanel {...all} baseline={pinnedRogue({ record: null, error: 'Backend down' })} />);
    expect(screen.getByText("Couldn't run A (Thief Rogue 4): Backend down")).toHaveClass('delta-error');
});

test('pinning, swapping and unpinning wait while a run is in progress', () => {
    const { rerender, all } = panel({ latest: record(9.5), busy: true });
    expect(screen.getByRole('button', { name: 'Pin as A' })).toBeDisabled();

    rerender(<ResultsPanel {...all} baseline={pinnedRogue()} />);
    expect(screen.getByRole('button', { name: 'Swap with A' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Unpin' })).toBeDisabled();
});

test('keeps the pinned A visible before there are results', () => {
    panel({ baseline: pinnedRogue({ record: null }) });

    expect(screen.getByText('Run a simulation to see your damage per turn.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Unpin' })).toBeEnabled();
});

test('downloads a report of the latest run, once the run has finished', async () => {
    const user = userEvent.setup();
    const { rerender, all, onDownload } = panel({ latest: record(9.5), busy: true });
    expect(screen.getByRole('button', { name: 'Download report' })).toBeDisabled();

    rerender(<ResultsPanel {...all} busy={false} />);
    await user.click(screen.getByRole('button', { name: 'Download report' }));
    expect(onDownload).toHaveBeenCalledOnce();

    rerender(<ResultsPanel {...all} busy={false} downloadError="Out of memory" />);
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't save the report: Out of memory");
});

test('has nothing to download before the first run', () => {
    panel({});

    expect(screen.queryByRole('button', { name: 'Download report' })).not.toBeInTheDocument();
});
