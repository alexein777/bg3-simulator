import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';

import { CHART_STATS, type ChartPoint } from '../acChart';
import { AcChart } from './AcChart';

function point(ac: number, meanDamage: number, hitRate: number): ChartPoint {
    return {
        ac,
        sampleSize: 1_000,
        metrics: {
            mean_damage: meanDamage,
            stddev_damage: 5,
            median_damage: Math.round(meanDamage),
            p90_damage: meanDamage + 8,
            p95_damage: meanDamage + 10,
            max_damage: 40,
            total_damage: meanDamage * 1_000,
            zero_damage_rate: 0.08,
            hit_rate: hitRate,
            crit_rate: 0.05,
            miss_rate: 1 - hitRate,
            nat1_rate: 0.05,
            failed_save_rate: null,
            mean_damage_per_save: null,
        },
    };
}

const POINTS = [point(10, 20.5, 0.85), point(12, 18.25, 0.75), point(14, 15.5, 0.65)];
const ready = { status: 'ready', points: POINTS, turnsPerAc: 1_000 } as const;

const DAMAGE = CHART_STATS.mean;
const noop = () => {};
const chart = () => screen.getByRole('slider', { name: 'Damage vs AC' });
const readout = () => document.querySelector('.chart-readout') as HTMLElement;

describe('AcChart', () => {
    test('says it is loading, or why it failed', () => {
        const { rerender } = render(
            <AcChart chart={{ status: 'loading' }} targetAc={12} stat={DAMAGE} onStatChange={noop} comparison={null} />,
        );
        expect(screen.getByText('Charting damage against other ACs…')).toBeInTheDocument();

        rerender(
            <AcChart chart={{ status: 'error', message: 'Backend down' }} targetAc={12} stat={DAMAGE} onStatChange={noop} comparison={null} />,
        );
        expect(screen.getByText("Couldn't chart damage vs AC. Backend down")).toBeInTheDocument();
        expect(screen.queryByRole('slider')).not.toBeInTheDocument();
    });

    test('reads out the target AC first', () => {
        render(<AcChart chart={ready} targetAc={12} stat={DAMAGE} onStatChange={noop} comparison={null} />);

        expect(within(readout()).getByText('AC 12 · your target')).toBeInTheDocument();
        expect(within(readout()).getByText('18.25')).toBeInTheDocument();
        expect(within(readout()).getByText('75% hit chance')).toBeInTheDocument();
        expect(within(readout()).getByText('8% whiffed turns')).toBeInTheDocument();
        expect(chart()).toHaveAttribute('aria-valuenow', '12');
        expect(chart()).toHaveAttribute('aria-valuetext', 'AC 12: 18.25 damage per turn');
        expect(screen.getByText(/Every AC uses 1,000 turns\./)).toBeInTheDocument();
    });

    describe('a turn of only saves', () => {
        // No attack rolls: the hit and crit chance are empty at every AC.
        const saveOnly = POINTS.map((p) => ({
            ...p,
            metrics: {
                ...p.metrics,
                hit_rate: null,
                crit_rate: null,
                miss_rate: null,
                nat1_rate: null,
                failed_save_rate: 0.6,
                mean_damage_per_save: 22.3,
            },
        }));
        const saves = { ...ready, points: saveOnly };

        test('disables the tabs it has no values for, and reads out its failed saves', () => {
            render(<AcChart chart={saves} targetAc={12} stat={DAMAGE} onStatChange={noop} comparison={null} />);

            expect(screen.getByRole('radio', { name: 'Hit %' })).toBeDisabled();
            expect(screen.getByRole('radio', { name: 'Crit %' })).toBeDisabled();
            expect(screen.getByRole('radio', { name: 'Whiffed %' })).toBeEnabled();
            expect(screen.getByRole('radio', { name: 'DPT' })).toBeChecked();
            expect(within(readout()).queryByText(/hit chance/)).toBeNull();
            expect(within(readout()).getByText('60% failed saves')).toBeInTheDocument();
        });

        test('a hit chance picked for an earlier run falls back to DPT', () => {
            render(<AcChart chart={saves} targetAc={12} stat={CHART_STATS.hit} onStatChange={noop} comparison={null} />);

            expect(chart()).toHaveAccessibleName('Damage vs AC');
            expect(screen.getByRole('radio', { name: 'DPT' })).toBeChecked();
            expect(within(readout()).getByText('18.25')).toBeInTheDocument();
        });

        test("a comparison without attack rolls draws only this run's hit chance", () => {
            render(
                <AcChart
                    chart={ready}
                    targetAc={12}
                    stat={CHART_STATS.hit}
                    onStatChange={noop}
                    comparison={{ legend: 'A: Caster', name: 'A', points: saveOnly }}
                />,
            );

            expect(screen.getByRole('slider', { name: 'Hit chance vs AC' })).toBeInTheDocument();
            expect(within(readout()).getByText('75.0%')).toBeInTheDocument();
            expect(within(readout()).queryByText(/^A /)).toBeNull();
            expect(document.querySelector('.chart-line-previous')).toBeNull();
        });
    });

    test('says when the target AC has more turns than the others', () => {
        const precise = POINTS.map((p) => (p.ac === 12 ? { ...p, sampleSize: 100_000 } : p));
        render(
            <AcChart chart={{ ...ready, points: precise }} targetAc={12} stat={DAMAGE} onStatChange={noop} comparison={null} />,
        );

        expect(
            screen.getByText(/AC 12 is this run \(100,000 turns\); the other ACs use 1,000 turns each\./),
        ).toBeInTheDocument();
    });

    test('arrow, Home and End keys move the readout between ACs', () => {
        render(<AcChart chart={ready} targetAc={12} stat={DAMAGE} onStatChange={noop} comparison={null} />);

        fireEvent.keyDown(chart(), { key: 'ArrowRight' });
        expect(within(readout()).getByText('AC 14')).toBeInTheDocument();
        expect(within(readout()).getByText('15.50')).toBeInTheDocument();
        fireEvent.keyDown(chart(), { key: 'ArrowRight' });
        expect(chart()).toHaveAttribute('aria-valuenow', '14');
        fireEvent.keyDown(chart(), { key: 'Home' });
        expect(chart()).toHaveAttribute('aria-valuenow', '10');
        fireEvent.keyDown(chart(), { key: 'ArrowLeft' });
        expect(chart()).toHaveAttribute('aria-valuenow', '10');
        fireEvent.keyDown(chart(), { key: 'End' });
        expect(chart()).toHaveAttribute('aria-valuenow', '14');
        fireEvent.keyDown(chart(), { key: 'a' });
        expect(chart()).toHaveAttribute('aria-valuenow', '14');
    });

    const pinned = {
        legend: 'A: Fighter',
        name: 'A',
        points: [point(12, 9.75, 0.6), point(14, 8, 0.5)],
    };

    test('shows the run it is compared with in the readout, legend and table', () => {
        render(<AcChart chart={ready} targetAc={12} stat={DAMAGE} onStatChange={noop} comparison={pinned} />);

        expect(within(readout()).getByText('A 9.75 (+8.50)')).toBeInTheDocument();
        expect(screen.getByText(/A: Fighter/)).toBeInTheDocument();

        const rows = within(screen.getByRole('table')).getAllByRole('row');
        expect(rows.map((row) => row.textContent)).toEqual([
            'ACDPTAChange',
            '1020.50––',
            '1218.259.75+8.50',
            '1415.508.00+7.50',
        ]);
        expect(rows[2]).toHaveClass('is-target');
    });

    test('charts another statistic, with its own units and comparison', () => {
        const { container } = render(
            <AcChart chart={ready} targetAc={12} stat={CHART_STATS.hit} onStatChange={noop} comparison={pinned} />,
        );

        const hitChart = screen.getByRole('slider', { name: 'Hit chance vs AC' });
        expect(hitChart).toHaveAttribute('aria-valuetext', 'AC 12: 75.0% hit chance');
        expect(within(readout()).getByText('75.0%')).toBeInTheDocument();
        expect(within(readout()).getByText('A 60.0% (+15.0 pts)')).toBeInTheDocument();
        expect(within(readout()).queryByText(/whiffed turns/)).not.toBeInTheDocument();
        const ticks = [...container.querySelectorAll('.chart-tick')].map((tick) => tick.textContent);
        expect(ticks).toContain('100%');
        expect(within(screen.getByRole('table')).getAllByRole('row')[2].textContent).toBe(
            '1275.0%60.0%+15.0 pts',
        );
    });

    test('draws the line, one dot per AC and the target marker', () => {
        const { container } = render(<AcChart chart={ready} targetAc={12} stat={DAMAGE} onStatChange={noop} comparison={null} />);

        expect(container.querySelector('.chart-line')?.getAttribute('d')).toMatch(/^M[\d.]+,[\d.]+ L/);
        expect(container.querySelectorAll('.chart-dot')).toHaveLength(3);
        expect(container.querySelectorAll('.chart-target-dot')).toHaveLength(1);
        expect(container.querySelector('.chart-line-previous')).toBeNull();
    });

    test('tabs under the chart pick the statistic', async () => {
        const user = userEvent.setup();
        const onStatChange = vi.fn();
        render(
            <AcChart chart={ready} targetAc={12} stat={DAMAGE} onStatChange={onStatChange} comparison={null} />,
        );

        const tabs = within(screen.getByRole('group', { name: 'Statistic to chart' })).getAllByRole('radio');
        expect(tabs.map((tab) => tab.closest('label')?.textContent)).toEqual([
            'DPT',
            'Median',
            'p90',
            'p95',
            'Max',
            'Hit %',
            'Crit %',
            'Whiffed %',
        ]);
        expect(screen.getByRole('radio', { name: 'DPT' })).toBeChecked();
        expect(screen.getByRole('radio', { name: 'p95' }).closest('label')).toHaveAttribute(
            'title',
            '1 turn in 20 deals at least this',
        );

        await user.click(screen.getByRole('radio', { name: 'p95' }));

        expect(onStatChange).toHaveBeenCalledWith('p95');
    });
});
