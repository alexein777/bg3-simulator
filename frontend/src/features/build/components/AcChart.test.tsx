import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import type { ChartPoint } from '../acChart';
import { AcChart } from './AcChart';

function point(ac: number, meanDamage: number, hitRate: number): ChartPoint {
    return { ac, meanDamage, hitRate, critRate: 0.05, zeroDamageRate: 0.08, sampleSize: 1_000 };
}

const POINTS = [point(10, 20.5, 0.85), point(12, 18.25, 0.75), point(14, 15.5, 0.65)];
const ready = { status: 'ready', points: POINTS, turnsPerAc: 1_000 } as const;

const chart = () => screen.getByRole('slider', { name: 'Damage vs AC' });
const readout = () => document.querySelector('.chart-readout') as HTMLElement;

describe('AcChart', () => {
    test('says it is loading, or why it failed', () => {
        const { rerender } = render(
            <AcChart chart={{ status: 'loading' }} targetAc={12} previous={null} />,
        );
        expect(screen.getByText('Charting damage against other ACs…')).toBeInTheDocument();

        rerender(
            <AcChart chart={{ status: 'error', message: 'Backend down' }} targetAc={12} previous={null} />,
        );
        expect(screen.getByText("Couldn't chart damage vs AC. Backend down")).toBeInTheDocument();
        expect(screen.queryByRole('slider')).not.toBeInTheDocument();
    });

    test('reads out the target AC first', () => {
        render(<AcChart chart={ready} targetAc={12} previous={null} />);

        expect(within(readout()).getByText('AC 12 · your target')).toBeInTheDocument();
        expect(within(readout()).getByText('18.25')).toBeInTheDocument();
        expect(within(readout()).getByText('75% hit chance')).toBeInTheDocument();
        expect(within(readout()).getByText('8% whiffed turns')).toBeInTheDocument();
        expect(chart()).toHaveAttribute('aria-valuenow', '12');
        expect(chart()).toHaveAttribute('aria-valuetext', 'AC 12: 18.25 damage per turn');
        expect(screen.getByText(/Every AC uses 1,000 turns\./)).toBeInTheDocument();
    });

    test('says when the target AC has more turns than the others', () => {
        const precise = POINTS.map((p) => (p.ac === 12 ? { ...p, sampleSize: 100_000 } : p));
        render(
            <AcChart chart={{ ...ready, points: precise }} targetAc={12} previous={null} />,
        );

        expect(
            screen.getByText(/AC 12 is this run \(100,000 turns\); the other ACs use 1,000 turns each\./),
        ).toBeInTheDocument();
    });

    test('arrow, Home and End keys move the readout between ACs', () => {
        render(<AcChart chart={ready} targetAc={12} previous={null} />);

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

    test('shows the previous run in the readout, legend and table', () => {
        const previous = { label: 'Fighter', points: [point(12, 9.75, 0.6), point(14, 8, 0.5)] };
        render(<AcChart chart={ready} targetAc={12} previous={previous} />);

        expect(within(readout()).getByText('previous run 9.75')).toBeInTheDocument();
        expect(screen.getByText(/Previous run \(Fighter\)/)).toBeInTheDocument();

        const rows = within(screen.getByRole('table')).getAllByRole('row');
        expect(rows.map((row) => row.textContent)).toEqual([
            'ACDamage per turnPrevious runHit chanceWhiffed turns',
            '1020.50–85%8%',
            '1218.259.7575%8%',
            '1415.508.0065%8%',
        ]);
        expect(rows[2]).toHaveClass('is-target');
    });

    test('draws the line, one dot per AC and the target marker', () => {
        const { container } = render(<AcChart chart={ready} targetAc={12} previous={null} />);

        expect(container.querySelector('.chart-line')?.getAttribute('d')).toMatch(/^M[\d.]+,[\d.]+ L/);
        expect(container.querySelectorAll('.chart-dot')).toHaveLength(3);
        expect(container.querySelectorAll('.chart-target-dot')).toHaveLength(1);
        expect(container.querySelector('.chart-line-previous')).toBeNull();
    });
});
