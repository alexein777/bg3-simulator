import {
    useEffect,
    useId,
    useRef,
    useState,
    type KeyboardEvent,
    type PointerEvent,
    type RefObject,
} from 'react';

import {
    areaPath,
    chartGeometry,
    linePath,
    nearestPoint,
    pointAt,
    type AcChartData,
    type ChartPoint,
} from '../acChart';

const FALLBACK_WIDTH = 320;
const MIN_WIDTH = 240;

/** The element's width in CSS pixels, so the SVG draws 1:1 and text stays small. */
function useWidth<T extends HTMLElement>(): [RefObject<T>, number] {
    const ref = useRef<T>(null);
    const [width, setWidth] = useState(FALLBACK_WIDTH);
    useEffect(() => {
        const element = ref.current;
        if (element === null || typeof ResizeObserver === 'undefined') {
            return undefined;
        }
        const observer = new ResizeObserver(([entry]) => {
            setWidth(Math.max(MIN_WIDTH, Math.round(entry.contentRect.width)));
        });
        observer.observe(element);
        return () => observer.disconnect();
    }, []);
    return [ref, width];
}

function chartHeight(width: number): number {
    return Math.round(Math.min(220, Math.max(150, width * 0.42)));
}

function percent(value: number): string {
    return `${Math.round(value * 100)}%`;
}

function turns(count: number): string {
    return count.toLocaleString('en-US');
}

function tickLabel(value: number): string {
    return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export type PreviousSeries = { label: string; points: ChartPoint[] };

type AcChartProps = {
    chart: AcChartData;
    targetAc: number;
    previous: PreviousSeries | null;
};

/** Damage per turn against every charted AC, for one run. */
export function AcChart({ chart, targetAc, previous }: AcChartProps) {
    if (chart.status === 'loading') {
        return <p className="chart-placeholder">Charting damage against other ACs…</p>;
    }
    if (chart.status === 'error') {
        return (
            <p className="chart-placeholder chart-error">
                Couldn't chart damage vs AC. {chart.message}
            </p>
        );
    }
    return (
        <ReadyChart
            points={chart.points}
            turnsPerAc={chart.turnsPerAc}
            targetAc={targetAc}
            previous={previous}
        />
    );
}

type ReadyChartProps = {
    points: ChartPoint[];
    turnsPerAc: number;
    targetAc: number;
    previous: PreviousSeries | null;
};

function ReadyChart({ points, turnsPerAc, targetAc, previous }: ReadyChartProps) {
    const [frameRef, width] = useWidth<HTMLDivElement>();
    const [selectedAc, setSelectedAc] = useState(targetAc);
    const gradientId = `ac-chart-fill-${useId().replace(/:/g, '')}`;

    const size = { width, height: chartHeight(width) };
    const previousPoints = previous?.points ?? [];
    const geometry = chartGeometry([points, previousPoints], size);
    const { x, y, left, right, top, bottom } = geometry;
    const selected = pointAt(points, selectedAc) ?? nearestPoint(points, targetAc);
    const target = pointAt(points, targetAc);
    const previousAtSelected = pointAt(previousPoints, selected.ac);

    function selectAt(event: PointerEvent<SVGSVGElement>): void {
        const rect = event.currentTarget.getBoundingClientRect();
        if (rect.width === 0) {
            return;
        }
        const svgX = ((event.clientX - rect.left) / rect.width) * size.width;
        setSelectedAc(nearestPoint(points, geometry.acAt(svgX)).ac);
    }

    function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
        const index = points.indexOf(selected);
        const moves: Partial<Record<string, number>> = {
            ArrowLeft: index - 1,
            ArrowDown: index - 1,
            ArrowRight: index + 1,
            ArrowUp: index + 1,
            Home: 0,
            End: points.length - 1,
        };
        const next = moves[event.key];
        if (next === undefined) {
            return;
        }
        event.preventDefault();
        setSelectedAc(points[Math.min(points.length - 1, Math.max(0, next))].ac);
    }

    return (
        <div className="ac-chart">
            <div className="chart-readout">
                <span className="chart-readout-ac">
                    AC {selected.ac}
                    {selected.ac === targetAc ? ' · your target' : ''}
                </span>
                <span>
                    <strong>{selected.meanDamage.toFixed(2)}</strong> damage per turn
                </span>
                <span>{percent(selected.hitRate)} hit chance</span>
                <span>{percent(selected.zeroDamageRate)} whiffed turns</span>
                {previousAtSelected ? (
                    <span className="chart-readout-previous">
                        previous run {previousAtSelected.meanDamage.toFixed(2)}
                    </span>
                ) : null}
            </div>

            <div
                ref={frameRef}
                className="chart-frame"
                role="slider"
                tabIndex={0}
                aria-label="Damage vs AC"
                aria-valuemin={points[0].ac}
                aria-valuemax={points[points.length - 1].ac}
                aria-valuenow={selected.ac}
                aria-valuetext={`AC ${selected.ac}: ${selected.meanDamage.toFixed(2)} damage per turn`}
                onKeyDown={onKeyDown}
            >
                <svg
                    width={size.width}
                    height={size.height}
                    viewBox={`0 0 ${size.width} ${size.height}`}
                    aria-hidden="true"
                    onPointerDown={selectAt}
                    onPointerMove={selectAt}
                    onPointerLeave={(event) => {
                        if (event.pointerType === 'mouse') {
                            setSelectedAc(targetAc);
                        }
                    }}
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
                                {tickLabel(tick)}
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

                    <path d={areaPath(points, geometry)} fill={`url(#${gradientId})`} />
                    {previousPoints.length > 0 ? (
                        <path className="chart-line-previous" d={linePath(previousPoints, geometry)} />
                    ) : null}
                    <path className="chart-line" d={linePath(points, geometry)} />
                    {points.map((point) => (
                        <circle
                            key={point.ac}
                            className="chart-dot"
                            cx={x(point.ac)}
                            cy={y(point.meanDamage)}
                            r={2}
                        />
                    ))}

                    {target ? (
                        <>
                            <line className="chart-target-line" x1={x(target.ac)} x2={x(target.ac)} y1={top} y2={bottom} />
                            <circle className="chart-target-dot" cx={x(target.ac)} cy={y(target.meanDamage)} r={4.5} />
                        </>
                    ) : null}
                    {selected.ac !== targetAc ? (
                        <>
                            <line className="chart-cursor" x1={x(selected.ac)} x2={x(selected.ac)} y1={top} y2={bottom} />
                            <circle className="chart-selected-dot" cx={x(selected.ac)} cy={y(selected.meanDamage)} r={4} />
                        </>
                    ) : null}
                </svg>
            </div>

            <div className="chart-legend">
                <span>
                    <i className="legend-swatch legend-current" /> This run
                </span>
                {previous ? (
                    <span>
                        <i className="legend-swatch legend-previous" /> Previous run ({previous.label})
                    </span>
                ) : null}
                <span>
                    <i className="legend-swatch legend-target" /> Your target
                </span>
            </div>
            <p className="hint">
                Tap or drag across the chart to read any AC.{' '}
                {target?.sampleSize === turnsPerAc
                    ? `Every AC uses ${turns(turnsPerAc)} turns.`
                    : `AC ${targetAc} is this run${target ? ` (${turns(target.sampleSize)} turns)` : ''}; ` +
                      `the other ACs use ${turns(turnsPerAc)} turns each.`}
            </p>

            <details className="chart-table">
                <summary>Show as a table</summary>
                <table>
                    <thead>
                        <tr>
                            <th scope="col">AC</th>
                            <th scope="col">Damage per turn</th>
                            {previous ? <th scope="col">Previous run</th> : null}
                            <th scope="col">Hit chance</th>
                            <th scope="col">Whiffed turns</th>
                        </tr>
                    </thead>
                    <tbody>
                        {points.map((point) => (
                            <tr key={point.ac} className={point.ac === targetAc ? 'is-target' : undefined}>
                                <th scope="row">{point.ac}</th>
                                <td>{point.meanDamage.toFixed(2)}</td>
                                {previous ? (
                                    <td>{pointAt(previous.points, point.ac)?.meanDamage.toFixed(2) ?? '–'}</td>
                                ) : null}
                                <td>{percent(point.hitRate)}</td>
                                <td>{percent(point.zeroDamageRate)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </details>
        </div>
    );
}
