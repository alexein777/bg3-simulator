import { render } from '@testing-library/react';
import { expect, test } from 'vitest';

import { CHART_STATS, chartGeometry, type PlotPoint } from '../acChart';
import { ChartSvg } from './ChartSvg';

const SIZE = { width: 300, height: 160 };
const SERIES: PlotPoint[] = [10, 12, 14].map((ac) => ({ ac, value: 30 - ac }));

function draw(selected?: PlotPoint, other: PlotPoint[] = []) {
    const { container } = render(
        <ChartSvg
            geometry={chartGeometry([SERIES, other], SIZE)}
            size={SIZE}
            stat={CHART_STATS.mean}
            series={SERIES}
            other={other}
            targetAc={12}
            selected={selected}
            gradientId="test-fill"
        />,
    );
    return container;
}

test('marks the target, and a cursor only where another AC is selected', () => {
    const atTarget = draw(SERIES[1]);
    expect(atTarget.querySelectorAll('.chart-target-dot')).toHaveLength(1);
    expect(atTarget.querySelector('.chart-cursor')).toBeNull();

    const elsewhere = draw(SERIES[2]);
    expect(elsewhere.querySelector('.chart-selected-dot')?.getAttribute('cx')).toBe(
        elsewhere.querySelectorAll('.chart-dot')[2].getAttribute('cx'),
    );
    expect(draw().querySelector('.chart-cursor')).toBeNull();
});

test('draws the compared run as a dashed line, and fills with its own gradient', () => {
    const container = draw(undefined, SERIES.map((point) => ({ ...point, value: point.value + 2 })));

    expect(container.querySelector('.chart-line-previous')).not.toBeNull();
    expect(container.querySelector('linearGradient')?.id).toBe('test-fill');
    expect(container.querySelector('svg > path')?.getAttribute('fill')).toBe('url(#test-fill)');
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
});
