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
    };
}

export type ChartPoint = {
    ac: number;
    meanDamage: number;
    hitRate: number;
    critRate: number;
    zeroDamageRate: number;
    sampleSize: number;
};

/** The chart of one run, kept with that run. */
export type AcChartData =
    | { status: 'loading' }
    | { status: 'error'; message: string }
    | { status: 'ready'; points: ChartPoint[]; turnsPerAc: number };

function toPoint(ac: number, sampleSize: number, metrics: TurnMetrics): ChartPoint {
    return {
        ac,
        meanDamage: metrics.mean_damage,
        hitRate: metrics.hit_rate,
        critRate: metrics.crit_rate,
        zeroDamageRate: metrics.zero_damage_rate,
        sampleSize,
    };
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

export function pointAt(points: ChartPoint[], ac: number): ChartPoint | undefined {
    return points.find((point) => point.ac === ac);
}

/** The point whose AC is closest to `ac` (the lower one on a tie). */
export function nearestPoint(points: ChartPoint[], ac: number): ChartPoint {
    if (points.length === 0) {
        throw new Error('nearestPoint needs at least one point');
    }
    return points.reduce((best, point) =>
        Math.abs(point.ac - ac) < Math.abs(best.ac - ac) ? point : best,
    );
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
    y: (damage: number) => number;
    /** The AC at an SVG x position, unrounded. */
    acAt: (x: number) => number;
};

/** Scales that fit every series (e.g. this run and the previous one). */
export function chartGeometry(series: ChartPoint[][], size: ChartSize): ChartGeometry {
    const all = series.flat();
    if (all.length === 0) {
        throw new Error('chartGeometry needs at least one point');
    }
    const minAc = Math.min(...all.map((p) => p.ac));
    const maxAc = Math.max(...all.map((p) => p.ac));
    const step = niceStep(Math.max(...all.map((p) => p.meanDamage)));
    const yMax = Math.max(step, Math.ceil(Math.max(...all.map((p) => p.meanDamage)) / step) * step);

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
        y: (damage) => bottom - (damage / yMax) * (bottom - top),
        acAt: (x) => minAc + ((x - left) / (right - left)) * acSpan,
    };
}

function coordinate(value: number): string {
    return String(Math.round(value * 10) / 10);
}

/** SVG path through the points' mean damage. */
export function linePath(points: ChartPoint[], geometry: ChartGeometry): string {
    return points
        .map(
            (p, i) =>
                `${i === 0 ? 'M' : 'L'}${coordinate(geometry.x(p.ac))},${coordinate(geometry.y(p.meanDamage))}`,
        )
        .join(' ');
}

/** The line closed down to zero damage, for the shaded area under it. */
export function areaPath(points: ChartPoint[], geometry: ChartGeometry): string {
    const baseline = coordinate(geometry.y(0));
    const first = coordinate(geometry.x(points[0].ac));
    const last = coordinate(geometry.x(points[points.length - 1].ac));
    return `${linePath(points, geometry)} L${last},${baseline} L${first},${baseline} Z`;
}
