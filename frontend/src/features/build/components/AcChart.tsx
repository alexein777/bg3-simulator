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
    CHART_STATS,
    CHART_STAT_LIST,
    chartGeometry,
    formatChange,
    formatStat,
    nearestPoint,
    plotPoints,
    pointAt,
    type AcChartData,
    type ChartPoint,
    type ChartStat,
    type ChartStatId,
} from '../acChart';
import { ChartSvg } from './ChartSvg';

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

export const STAT_TABS = CHART_STAT_LIST.map((chartStat) => ({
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

/**
 * The tabs, with those this run has no values for disabled: a turn of only
 * saves has no hit or crit chance.
 */
function statTabs(points: ChartPoint[]) {
    return STAT_TABS.map((tab) =>
        plotPoints(points, CHART_STATS[tab.value]).length > 0
            ? tab
            : { ...tab, disabled: true, title: `${tab.title}: this turn makes no attack rolls` },
    );
}

function ReadyChart({ points, turnsPerAc, targetAc, stat: picked, onStatChange, comparison }: ReadyChartProps) {
    const [frameRef, width] = useWidth<HTMLDivElement>();
    const [selectedAc, setSelectedAc] = useState(targetAc);
    const gradientId = `ac-chart-fill-${useId().replace(/:/g, '')}`;

    // A statistic this run has no values for (picked for an earlier run) falls back to DPT.
    const stat = plotPoints(points, picked).length > 0 ? picked : CHART_STATS.mean;
    const size = { width, height: chartHeight(width) };
    const series = plotPoints(points, stat);
    const other = comparison ? plotPoints(comparison.points, stat) : [];
    const geometry = chartGeometry([series, other], size);
    const selected = pointAt(series, selectedAc) ?? nearestPoint(series, targetAc);
    const selectedRun = pointAt(points, selected.ac);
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
                        {selectedRun.metrics.hit_rate !== null ? (
                            <span>{percent(selectedRun.metrics.hit_rate)} hit chance</span>
                        ) : null}
                        {selectedRun.metrics.failed_save_rate !== null ? (
                            <span>{percent(selectedRun.metrics.failed_save_rate)} failed saves</span>
                        ) : null}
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
                <ChartSvg
                    geometry={geometry}
                    size={size}
                    stat={stat}
                    series={series}
                    other={other}
                    targetAc={targetAc}
                    selected={selected}
                    gradientId={gradientId}
                    onPointerDown={selectAt}
                    onPointerMove={selectAt}
                    onPointerLeave={(event) => {
                        if (event.pointerType === 'mouse') {
                            setSelectedAc(targetAc);
                        }
                    }}
                />
            </div>

            <SegmentedControl
                name="chart-statistic"
                label="Statistic to chart"
                hideLabel
                className="chart-stat-tabs"
                value={stat.id}
                options={statTabs(points)}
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
