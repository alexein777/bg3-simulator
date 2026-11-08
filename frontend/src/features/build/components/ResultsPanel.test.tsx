import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import type { TurnSimulationResponse } from '../../../api/types';
import { ResultsPanel, type RunRecord } from './ResultsPanel';

function record(mean: number, overrides: Partial<RunRecord> = {}): RunRecord {
    const response: TurnSimulationResponse = {
        sample_size: 1_000,
        seed: null,
        metrics: {
            mean_damage: mean,
            stddev_damage: 1,
            median_damage: 8.5,
            p90_damage: 14,
            p95_damage: 16,
            max_damage: 20,
            total_damage: mean * 1_000,
            zero_damage_rate: 0.1,
            hit_rate: 0.65,
            crit_rate: 0.05,
            miss_rate: 0.35,
            nat1_rate: 0.05,
        },
        damage_by_source: [],
    };
    return {
        id: 1,
        response,
        label: 'Fighter',
        targetAc: 15,
        seed: null,
        chart: { status: 'loading' },
        ...overrides,
    };
}

test('shows the headline, stats and run context', () => {
    render(<ResultsPanel latest={record(9.5)} previous={null} />);

    expect(screen.getByText('9.50')).toBeInTheDocument();
    expect(screen.getByText('Fighter vs AC 15 · 1,000 turns · random seed')).toBeInTheDocument();
    expect(screen.getByText('8.5')).toBeInTheDocument();
    expect(screen.getByText('65.0%')).toBeInTheDocument();
    expect(screen.queryByText('Where the damage comes from')).not.toBeInTheDocument();
    expect(screen.queryByText(/vs previous run/)).not.toBeInTheDocument();
});

test.each([
    [12, 'delta-up', '+2.50 vs previous run (Fighter: 9.50 at AC 15)'],
    [7, 'delta-down', '−2.50 vs previous run (Fighter: 9.50 at AC 15)'],
    [9.5, 'delta-same', '±0.00 vs previous run (Fighter: 9.50 at AC 15)'],
])('compares a mean of %s with the previous run', (mean, className, text) => {
    render(<ResultsPanel latest={record(mean)} previous={record(9.5)} />);

    expect(screen.getByText(text)).toHaveClass(className);
});

test('charts damage vs AC under the stats, with the previous run when it has a chart', () => {
    const chartOf = (mean: number) =>
        ({
            status: 'ready',
            turnsPerAc: 500,
            points: [14, 15, 16].map((ac) => ({
                ac,
                meanDamage: mean - (ac - 15),
                hitRate: 0.6,
                critRate: 0.05,
                zeroDamageRate: 0.1,
                sampleSize: 1_000,
            })),
        }) as const;
    const { container, rerender } = render(
        <ResultsPanel latest={record(9.5)} previous={record(8, { id: 0 })} />,
    );
    expect(screen.getByText('Damage vs AC')).toBeInTheDocument();
    expect(screen.getByText('Charting damage against other ACs…')).toBeInTheDocument();

    rerender(
        <ResultsPanel
            latest={record(9.5, { id: 2, chart: chartOf(9.5) })}
            previous={record(8, { id: 1, chart: chartOf(8) })}
        />,
    );
    expect(screen.getByRole('slider', { name: 'Damage vs AC' })).toHaveAttribute('aria-valuenow', '15');
    expect(screen.getByText('previous run 8.00')).toBeInTheDocument();
    expect(container.querySelector('.chart-line-previous')).not.toBeNull();
});
