import {
    useEffect,
    useId,
    useRef,
    useState,
    type KeyboardEvent,
    type PointerEvent,
    type RefObject,
} from 'react';

import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import {
    areaPath,
    CHART_STAT_LIST,
    chartGeometry,
    formatChange,
    formatStat,
    linePath,
    nearestPoint,
    plotPoints,
    pointAt,
    tickLabel,
    type AcChartData,
    type ChartPoint,
    type ChartStat,
    type ChartStatId,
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

/** The run a chart is compared with: the pinned build A, or the previous run. */
export type ComparisonSeries = {
    /** "A: Champion Fighter 4" or "Previous run (Fighter)". */
    legend: string;
    /** Before its value in the readout and as a table column: "A" or "Previous run". */
    name: string;
    points: ChartPoint[];
};

const STAT_TABS = CHART_STAT_LIST.map((chartStat) => ({
    value: chartStat.id,
    label: chartStat.tab,
    title: chartStat.description,
}));

type AcChartProps = {
    chart: AcChartData;
    targetAc: number;
    stat: ChartStat;
    /** The tabs under the chart pick the statistic. */
    onStatChange: (id: ChartStatId) => void;
    comparison: ComparisonSeries | null;
};

/** One statistic of a run against every charted AC. */
export function AcChart({ chart, targetAc, stat, onStatChange, comparison }: AcChartProps) {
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
            stat={stat}
            onStatChange={onStatChange}
            comparison={comparison}
        />
    );
}

type ReadyChartProps = {
    points: ChartPoint[];
    turnsPerAc: number;
    targetAc: number;
    stat: ChartStat;
    onStatChange: (id: ChartStatId) => void;
    comparison: ComparisonSeries | null;
};

function ReadyChart({ points, turnsPerAc, targetAc, stat, onStatChange, comparison }: ReadyChartProps) {
    const [frameRef, width] = useWidth<HTMLDivElement>();
    const [selectedAc, setSelectedAc] = useState(targetAc);
    const gradientId = `ac-chart-fill-${useId().replace(/:/g, '')}`;

    const size = { width, height: chartHeight(width) };
    const series = plotPoints(points, stat);
    const other = comparison ? plotPoints(comparison.points, stat) : [];
    const geometry = chartGeometry([series, other], size);
    const { x, y, left, right, top, bottom } = geometry;
    const selected = pointAt(series, selectedAc) ?? nearestPoint(series, targetAc);
    const selectedRun = pointAt(points, selected.ac);
    const target = pointAt(series, targetAc);
    const targetSample = pointAt(points, targetAc)?.sampleSize;
    const otherAtSelected = pointAt(other, selected.ac);

    function selectAt(event: PointerEvent<SVGSVGElement>): void {
        const rect = event.currentTarget.getBoundingClientRect();
        if (rect.width === 0) {
            return;
        }
        const svgX = ((event.clientX - rect.left) / rect.width) * size.width;
        setSelectedAc(nearestPoint(series, geometry.acAt(svgX)).ac);
    }

    function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
        const index = series.indexOf(selected);
        const moves: Partial<Record<string, number>> = {
            ArrowLeft: index - 1,
            ArrowDown: index - 1,
            ArrowRight: index + 1,
            ArrowUp: index + 1,
            Home: 0,
            End: series.length - 1,
        };
        const next = moves[event.key];
        if (next === undefined) {
            return;
        }
        event.preventDefault();
        setSelectedAc(series[Math.min(series.length - 1, Math.max(0, next))].ac);
    }

    return (
        <div className="ac-chart">
            <div className="chart-readout">
                <span className="chart-readout-ac">
                    AC {selected.ac}
                    {selected.ac === targetAc ? ' · your target' : ''}
                </span>
                <span>
                    <strong>{formatStat(stat, selected.value)}</strong> {stat.readout}
                </span>
                {stat.id === 'mean' && selectedRun ? (
                    <>
                        <span>{percent(selectedRun.metrics.hit_rate)} hit chance</span>
                        <span>{percent(selectedRun.metrics.zero_damage_rate)} whiffed turns</span>
                    </>
                ) : null}
                {comparison && otherAtSelected ? (
                    <span className="chart-readout-previous">
                        {`${comparison.name} ${formatStat(stat, otherAtSelected.value)} ` +
                            `(${formatChange(stat, selected.value - otherAtSelected.value)})`}
                    </span>
                ) : null}
            </div>

            <div
                ref={frameRef}
                className="chart-frame"
                role="slider"
                tabIndex={0}
                aria-label={stat.title}
                aria-valuemin={series[0].ac}
                aria-valuemax={series[series.length - 1].ac}
                aria-valuenow={selected.ac}
                aria-valuetext={`AC ${selected.ac}: ${formatStat(stat, selected.value)} ${stat.readout}`}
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
                    {other.length > 0 ? (
                        <path className="chart-line-previous" d={linePath(other, geometry)} />
                    ) : null}
                    <path className="chart-line" d={linePath(series, geometry)} />
                    {series.map((point) => (
                        <circle
                            key={point.ac}
                            className="chart-dot"
                            cx={x(point.ac)}
                            cy={y(point.value)}
                            r={2}
                        />
                    ))}

                    {target ? (
                        <>
                            <line className="chart-target-line" x1={x(target.ac)} x2={x(target.ac)} y1={top} y2={bottom} />
                            <circle className="chart-target-dot" cx={x(target.ac)} cy={y(target.value)} r={4.5} />
                        </>
                    ) : null}
                    {selected.ac !== targetAc ? (
                        <>
                            <line className="chart-cursor" x1={x(selected.ac)} x2={x(selected.ac)} y1={top} y2={bottom} />
                            <circle className="chart-selected-dot" cx={x(selected.ac)} cy={y(selected.value)} r={4} />
                        </>
                    ) : null}
                </svg>
            </div>

            <SegmentedControl
                name="chart-statistic"
                label="Statistic to chart"
                hideLabel
                className="chart-stat-tabs"
                value={stat.id}
                options={STAT_TABS}
                onChange={onStatChange}
            />

            <div className="chart-legend">
                <span>
                    <i className="legend-swatch legend-current" /> This run
                </span>
                {comparison ? (
                    <span>
                        <i className="legend-swatch legend-previous" /> {comparison.legend}
                    </span>
                ) : null}
                <span>
                    <i className="legend-swatch legend-target" /> Your target
                </span>
            </div>
            <p className="hint">
                Tap or drag across the chart to read any AC.{' '}
                {targetSample === turnsPerAc
                    ? `Every AC uses ${turns(turnsPerAc)} turns.`
                    : `AC ${targetAc} is this run${targetSample ? ` (${turns(targetSample)} turns)` : ''}; ` +
                      `the other ACs use ${turns(turnsPerAc)} turns each.`}
            </p>

            <details className="chart-table">
                <summary>Show as a table</summary>
                <table>
                    <thead>
                        <tr>
                            <th scope="col">AC</th>
                            <th scope="col">{stat.column}</th>
                            {comparison ? (
                                <>
                                    <th scope="col">{comparison.name}</th>
                                    <th scope="col">Change</th>
                                </>
                            ) : null}
                        </tr>
                    </thead>
                    <tbody>
                        {series.map((point) => {
                            const compared = pointAt(other, point.ac);
                            return (
                                <tr key={point.ac} className={point.ac === targetAc ? 'is-target' : undefined}>
                                    <th scope="row">{point.ac}</th>
                                    <td>{formatStat(stat, point.value)}</td>
                                    {comparison ? (
                                        <>
                                            <td>{compared ? formatStat(stat, compared.value) : '–'}</td>
                                            <td>
                                                {compared ? formatChange(stat, point.value - compared.value) : '–'}
                                            </td>
                                        </>
                                    ) : null}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </details>
        </div>
    );
}
