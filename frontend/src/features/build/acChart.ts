// Damage vs AC: which ACs to chart, the sweep request, and the chart geometry.
// The target AC's point is the headline run itself. The other ACs come from
// one /sweep/ac request with the run's turns, up to 10,000 each; the backend
// gives every AC its own RNG from the same seed, so each point is
// reproducible on its own and equals a run at that AC.
import type {
    AcSweepRequest,
    AcSweepRow,
    TurnMetrics,
    TurnSimulationRequest,
} from '../../api/types';
import { MAX_TARGET_AC } from './rules';

export const CHART_MIN_AC = 10;
export const CHART_AC_STEP = 2;
// Product owner, D9 (2026-11-08): at 10,000 turns a point's 95% margin is
// about ±0.1-0.2 damage per turn, so a Precise run charts at 10,000 per AC.
const MAX_CHART_TURNS = 10_000;

/** Even ACs from 10 to 36 plus the target AC, so a low target extends the range. */
export function chartAcs(targetAc: number): number[] {
    const acs = new Set([targetAc]);
    for (let ac = CHART_MIN_AC; ac <= MAX_TARGET_AC; ac += CHART_AC_STEP) {
        acs.add(ac);
    }
    return [...acs].sort((a, b) => a - b);
}

/** Turns per charted AC: the run's own, up to 10,000. */
export function chartTurnsPerAc(iterations: number): number {
    return Math.min(MAX_CHART_TURNS, iterations);
}

/** Sweep every charted AC except the target, which the run itself covers. */
export function sweepRequestFor(run: TurnSimulationRequest): AcSweepRequest {
    return {
        iterations: chartTurnsPerAc(run.iterations),
        seed: run.seed,
        ac_values: chartAcs(run.target_ac).filter((ac) => ac !== run.target_ac),
        plan: run.plan,
        budget_spec: run.budget_spec,
        target_defenses: run.target_defenses,
        target_saves: run.target_saves,
    };
}

/** One charted AC: every metric of its run, so the chart can show any statistic. */
export type ChartPoint = {
    ac: number;
    sampleSize: number;
    metrics: TurnMetrics;
};

/** The chart of one run, kept with that run. */
export type AcChartData =
    | { status: 'loading' }
    | { status: 'error'; message: string }
    | { status: 'ready'; points: ChartPoint[]; turnsPerAc: number };

function toPoint(ac: number, sampleSize: number, metrics: TurnMetrics): ChartPoint {
    return { ac, sampleSize, metrics };
}

/** Sweep rows plus the run's own result at its target AC, sorted by AC. */
export function chartPoints(
    rows: AcSweepRow[],
    target: { ac: number; sampleSize: number; metrics: TurnMetrics },
): ChartPoint[] {
    const swept = rows
        .filter((row) => row.ac !== target.ac)
        .map((row) => toPoint(row.ac, row.sample_size, row.metrics));
    return [...swept, toPoint(target.ac, target.sampleSize, target.metrics)].sort(
        (a, b) => a.ac - b.ac,
    );
}

export function pointAt<P extends { ac: number }>(points: P[], ac: number): P | undefined {
    return points.find((point) => point.ac === ac);
}

/** The point whose AC is closest to `ac` (the lower one on a tie). */
export function nearestPoint<P extends { ac: number }>(points: P[], ac: number): P {
    if (points.length === 0) {
        throw new Error('nearestPoint needs at least one point');
    }
    return points.reduce((best, point) =>
        Math.abs(point.ac - ac) < Math.abs(best.ac - ac) ? point : best,
    );
}

// --- Statistics ----------------------------------------------------------------

export type ChartStatId =
    | 'mean'
    | 'median'
    | 'p90'
    | 'p95'
    | 'max'
    | 'hit'
    | 'crit'
    | 'whiffed';

/** The statistics of saving throws (S11s): they don't depend on AC, so they aren't charted. */
export type SaveStatId = 'failed_saves' | 'save_damage';

/** One statistic of a run: how to read it from the metrics, and how to show it. */
export type Statistic = {
    id: ChartStatId | SaveStatId;
    /** What the statistic means. */
    description: string;
    /** Its label in tables. */
    column: string;
    /** 'average': damage to 2 decimals; 'damage': whole or 1 decimal; 'percent'. */
    unit: 'average' | 'damage' | 'percent';
    /** Null when the run had nothing to count, e.g. a hit chance without attack rolls. */
    value: (metrics: TurnMetrics) => number | null;
};

/** A statistic the damage vs AC chart can plot. */
export type ChartStat = Statistic & {
    id: ChartStatId;
    /** The tab under the chart: "DPT", "p95". */
    tab: string;
    /** "Damage vs AC": the chart's title and accessible name. */
    title: string;
    /** After the value in the readout: "16.21 damage per turn". */
    readout: string;
};

type StatText = Omit<ChartStat, 'id' | 'unit' | 'value'>;

function stat(
    id: ChartStatId,
    unit: ChartStat['unit'],
    value: (metrics: TurnMetrics) => number | null,
    text: StatText,
): ChartStat {
    return { id, unit, value, ...text };
}

/** What the chart can plot, in the order of its tabs. */
export const CHART_STAT_LIST: readonly ChartStat[] = [
    stat('mean', 'average', (m) => m.mean_damage, {
        tab: 'DPT',
        description: 'Average damage per turn',
        title: 'Damage vs AC',
        readout: 'damage per turn',
        column: 'DPT',
    }),
    stat('median', 'damage', (m) => m.median_damage, {
        tab: 'Median',
        description: 'Half of all turns deal at least this',
        title: 'Median damage vs AC',
        readout: 'median damage',
        column: 'Median',
    }),
    stat('p90', 'damage', (m) => m.p90_damage, {
        tab: 'p90',
        description: '1 turn in 10 deals at least this',
        title: 'p90 damage vs AC',
        readout: 'p90 damage',
        column: 'p90',
    }),
    stat('p95', 'damage', (m) => m.p95_damage, {
        tab: 'p95',
        description: '1 turn in 20 deals at least this',
        title: 'p95 damage vs AC',
        readout: 'p95 damage',
        column: 'p95',
    }),
    stat('max', 'damage', (m) => m.max_damage, {
        tab: 'Max',
        description: 'The highest single turn',
        title: 'Max damage vs AC',
        readout: 'max damage',
        column: 'Max',
    }),
    stat('hit', 'percent', (m) => m.hit_rate, {
        tab: 'Hit %',
        description: 'Chance that an attack hits',
        title: 'Hit chance vs AC',
        readout: 'hit chance',
        column: 'Hit chance',
    }),
    stat('crit', 'percent', (m) => m.crit_rate, {
        tab: 'Crit %',
        description: 'Chance that an attack crits',
        title: 'Crit chance vs AC',
        readout: 'crit chance',
        column: 'Crit chance',
    }),
    stat('whiffed', 'percent', (m) => m.zero_damage_rate, {
        tab: 'Whiffed %',
        description: 'Turns that deal no damage',
        title: 'Whiffed turns vs AC',
        readout: 'whiffed turns',
        column: 'Whiffed turns',
    }),
];

export const CHART_STATS = Object.fromEntries(
    CHART_STAT_LIST.map((chartStat) => [chartStat.id, chartStat]),
) as Record<ChartStatId, ChartStat>;

/** The saving throw statistics, shown apart from the attack ones (S11s). */
export const SAVE_STAT_LIST: readonly Statistic[] = [
    {
        id: 'failed_saves',
        unit: 'percent',
        value: (m) => m.failed_save_rate,
        description: 'Chance that the target fails a save',
        column: 'Failed saves',
    },
    {
        id: 'save_damage',
        unit: 'average',
        value: (m) => m.mean_damage_per_save,
        description: 'Average damage the target takes per save, after halving and resistances',
        column: 'Damage per save',
    },
];

/** What an empty statistic shows: the run had nothing to count. */
export const NO_VALUE = '–';

/** A statistic's value as shown: 16.21 (average), 15 or 25.4 (other damage), 60.3%. */
export function formatStat(stat: Statistic, value: number | null): string {
    if (value === null) {
        return NO_VALUE;
    }
    if (stat.unit === 'percent') {
        return `${(value * 100).toFixed(1)}%`;
    }
    if (stat.unit === 'average') {
        return value.toFixed(2);
    }
    return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/** A difference as shown: +2.31, −0.5, ±0.00, or +4.4 pts for percentages. */
export function formatChange(stat: Statistic, change: number): string {
    const shown =
        stat.unit === 'percent'
            ? `${(Math.abs(change) * 100).toFixed(1)} pts`
            : Math.abs(change).toFixed(stat.unit === 'average' ? 2 : 1);
    const sign = Number.parseFloat(shown) === 0 ? '±' : change > 0 ? '+' : '−';
    return `${sign}${shown}`;
}

/** An axis tick label: 5, 2.5 or 40%. */
export function tickLabel(stat: ChartStat, value: number): string {
    if (stat.unit === 'percent') {
        return `${Math.round(value * 100)}%`;
    }
    return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/** A value to plot at an AC. */
export type PlotPoint = { ac: number; value: number };

/** The statistic at each AC where it has a value (a hit chance needs attack rolls). */
export function plotPoints(points: ChartPoint[], stat: ChartStat): PlotPoint[] {
    return points.flatMap((point) => {
        const value = stat.value(point.metrics);
        return value === null ? [] : [{ ac: point.ac, value }];
    });
}

// --- Geometry -------------------------------------------------------------------

/** A round step (1, 2 or 5 x 10^n) that splits 0..max into at most five intervals. */
export function niceStep(max: number): number {
    if (max <= 0) {
        return 1;
    }
    const raw = max / 5;
    const magnitude = 10 ** Math.floor(Math.log10(raw));
    return [1, 2, 5].map((m) => m * magnitude).find((step) => step >= raw) ?? 10 * magnitude;
}

export type ChartSize = { width: number; height: number };

const MARGIN = { left: 30, right: 10, top: 10, bottom: 20 };

export type ChartGeometry = {
    minAc: number;
    maxAc: number;
    yMax: number;
    xTicks: number[];
    yTicks: number[];
    /** Plot-area bounds in SVG units. */
    left: number;
    right: number;
    top: number;
    bottom: number;
    x: (ac: number) => number;
    y: (value: number) => number;
    /** The AC at an SVG x position, unrounded. */
    acAt: (x: number) => number;
};

/** Scales that fit every series (e.g. this run and the one it's compared with). */
export function chartGeometry(series: PlotPoint[][], size: ChartSize): ChartGeometry {
    const all = series.flat();
    if (all.length === 0) {
        throw new Error('chartGeometry needs at least one point');
    }
    const minAc = Math.min(...all.map((p) => p.ac));
    const maxAc = Math.max(...all.map((p) => p.ac));
    const highest = Math.max(...all.map((p) => p.value));
    const step = niceStep(highest);
    const yMax = Math.max(step, Math.ceil(highest / step) * step);

    const left = MARGIN.left;
    const right = size.width - MARGIN.right;
    const top = MARGIN.top;
    const bottom = size.height - MARGIN.bottom;
    const acSpan = Math.max(1, maxAc - minAc);

    const yTicks: number[] = [];
    for (let i = 0; i * step <= yMax + step / 1000; i++) {
        yTicks.push(Number((i * step).toPrecision(6)));
    }
    const xTicks: number[] = [];
    for (let ac = Math.ceil(minAc / 5) * 5; ac <= maxAc; ac += 5) {
        xTicks.push(ac);
    }

    return {
        minAc,
        maxAc,
        yMax,
        xTicks,
        yTicks,
        left,
        right,
        top,
        bottom,
        x: (ac) => left + ((ac - minAc) / acSpan) * (right - left),
        y: (value) => bottom - (value / yMax) * (bottom - top),
        acAt: (x) => minAc + ((x - left) / (right - left)) * acSpan,
    };
}

function coordinate(value: number): string {
    return String(Math.round(value * 10) / 10);
}

/** SVG path through the points. */
export function linePath(points: PlotPoint[], geometry: ChartGeometry): string {
    return points
        .map(
            (p, i) =>
                `${i === 0 ? 'M' : 'L'}${coordinate(geometry.x(p.ac))},${coordinate(geometry.y(p.value))}`,
        )
        .join(' ');
}

/** The line closed down to zero, for the shaded area under it. */
export function areaPath(points: PlotPoint[], geometry: ChartGeometry): string {
    const baseline = coordinate(geometry.y(0));
    const first = coordinate(geometry.x(points[0].ac));
    const last = coordinate(geometry.x(points[points.length - 1].ac));
    return `${linePath(points, geometry)} L${last},${baseline} L${first},${baseline} Z`;
}
