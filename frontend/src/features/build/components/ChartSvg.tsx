import type { SVGProps } from 'react';

import {
    areaPath,
    linePath,
    tickLabel,
    type ChartGeometry,
    type ChartSize,
    type ChartStat,
    type PlotPoint,
} from '../acChart';

type ChartSvgProps = {
    geometry: ChartGeometry;
    size: ChartSize;
    stat: ChartStat;
    series: PlotPoint[];
    /** The run it's compared with, as a dashed line; empty for none. */
    other: PlotPoint[];
    targetAc: number;
    /** A point picked away from the target, marked with a cursor. */
    selected?: PlotPoint;
    /** Unique in the document: it names the shaded area's gradient. */
    gradientId: string;
} & Pick<SVGProps<SVGSVGElement>, 'className' | 'onPointerDown' | 'onPointerMove' | 'onPointerLeave'>;

/**
 * One statistic against AC, drawn as an SVG. The interactive chart and the
 * downloaded report both draw with it; its colors come from styles.css.
 */
export function ChartSvg({
    geometry,
    size,
    stat,
    series,
    other,
    targetAc,
    selected,
    gradientId,
    ...svgProps
}: ChartSvgProps) {
    const { x, y, left, right, top, bottom } = geometry;
    const target = series.find((point) => point.ac === targetAc);
    const cursor = selected && selected.ac !== targetAc ? selected : undefined;

    return (
        <svg
            width={size.width}
            height={size.height}
            viewBox={`0 0 ${size.width} ${size.height}`}
            aria-hidden="true"
            {...svgProps}
        >
            <defs>
                <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="var(--gold)" stopOpacity="0.38" />
                    <stop offset="100%" stopColor="var(--gold)" stopOpacity="0.02" />
                </linearGradient>
            </defs>
            {geometry.yTicks.map((tick) => (
                <g key={`y${tick}`}>
                    <line className="chart-grid" x1={left} x2={right} y1={y(tick)} y2={y(tick)} />
                    <text className="chart-tick" x={left - 6} y={y(tick)} dy="0.32em" textAnchor="end">
                        {tickLabel(stat, tick)}
                    </text>
                </g>
            ))}
            {geometry.xTicks.map((ac) => (
                <text key={`x${ac}`} className="chart-tick" x={x(ac)} y={bottom + 14} textAnchor="middle">
                    {ac}
                </text>
            ))}
            <text className="chart-tick chart-axis-name" x={left - 12} y={bottom + 14} textAnchor="end">
                AC
            </text>

            <path d={areaPath(series, geometry)} fill={`url(#${gradientId})`} />
            {other.length > 0 ? <path className="chart-line-previous" d={linePath(other, geometry)} /> : null}
            <path className="chart-line" d={linePath(series, geometry)} />
            {series.map((point) => (
                <circle key={point.ac} className="chart-dot" cx={x(point.ac)} cy={y(point.value)} r={2} />
            ))}

            {target ? (
                <>
                    <line className="chart-target-line" x1={x(target.ac)} x2={x(target.ac)} y1={top} y2={bottom} />
                    <circle className="chart-target-dot" cx={x(target.ac)} cy={y(target.value)} r={4.5} />
                </>
            ) : null}
            {cursor ? (
                <>
                    <line className="chart-cursor" x1={x(cursor.ac)} x2={x(cursor.ac)} y1={top} y2={bottom} />
                    <circle className="chart-selected-dot" cx={x(cursor.ac)} cy={y(cursor.value)} r={4} />
                </>
            ) : null}
        </svg>
    );
}
