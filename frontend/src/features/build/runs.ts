// Finished runs, and the pinned build "A" that later runs are compared with.
// A is rerun with the current run's target, seed and turns whenever its
// compiled request changes (decision D10), so A and B always share conditions.
import type { TurnSimulationRequest, TurnSimulationResponse } from '../../api/types';
import type { AcChartData } from './acChart';
import type { Build, Scenario } from './model';

/** A finished run, with the build and request it used (the form may have changed since). */
export type RunRecord = {
    /** Increases with every run. */
    id: number;
    build: Build;
    request: TurnSimulationRequest;
    response: TurnSimulationResponse;
    label: string;
    targetAc: number;
    /** The scenario's other half: it decides which attacks can Sneak Attack. */
    allyNextToTarget: boolean;
    /** Whether the target was hurt: it decides Toll the Dead's dice (S11b). */
    targetHurt: boolean;
    seed: number | null;
    /** Damage vs AC, which loads after the run itself. */
    chart: AcChartData;
};

/** The pinned build A. */
export type Baseline = {
    build: Build;
    /** A's run under the latest settings; null before it has one, or while it reruns. */
    record: RunRecord | null;
    /** Why A couldn't run under the latest settings. */
    error: string | null;
};

/** z for a two-sided 95% interval under the normal approximation. */
const Z_95 = 1.96;

/**
 * The 95% margin of error of a run's average damage per turn (decision D12):
 * the true average is very likely within this of the simulated one. It comes
 * from dice luck alone, so more turns shrink it, and a fixed seed doesn't.
 * Null below two turns, where there is no spread to measure.
 */
export function meanMargin(response: TurnSimulationResponse): number | null {
    const { sample_size: turns } = response;
    return turns < 2 ? null : (Z_95 * response.metrics.stddev_damage) / Math.sqrt(turns);
}

export function runLabel(build: Build): string {
    return build.character.name.trim() || 'Your build';
}

export function newRunRecord(
    id: number,
    build: Build,
    scenario: Scenario,
    request: TurnSimulationRequest,
    response: TurnSimulationResponse,
): RunRecord {
    return {
        id,
        build,
        request,
        response,
        label: runLabel(build),
        targetAc: request.target_ac,
        allyNextToTarget: scenario.allyNextToTarget,
        targetHurt: scenario.targetHurt,
        seed: request.seed,
        chart: { status: 'loading' },
    };
}

/** Structural equality of JSON-like values (plain objects, arrays, primitives). */
export function jsonEqual(a: unknown, b: unknown): boolean {
    if (a === b) {
        return true;
    }
    if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
        return false;
    }
    if (Array.isArray(a) || Array.isArray(b)) {
        return (
            Array.isArray(a) &&
            Array.isArray(b) &&
            a.length === b.length &&
            a.every((item, i) => jsonEqual(item, b[i]))
        );
    }
    const aEntries = Object.entries(a);
    const bObject = b as Record<string, unknown>;
    return (
        aEntries.length === Object.keys(b).length &&
        aEntries.every(([key, value]) => key in bObject && jsonEqual(value, bObject[key]))
    );
}

export function pinBaseline(run: RunRecord): Baseline {
    return { build: run.build, record: run, error: null };
}

/** A must run again unless its last run used exactly this request. */
export function baselineNeedsRun(baseline: Baseline, request: TurnSimulationRequest): boolean {
    return baseline.record === null || !jsonEqual(baseline.record.request, request);
}

export type Comparison = { build: Build; latest: RunRecord | null; baseline: Baseline };

/**
 * Swap the editor's build with A, so neither is lost. The latest run becomes
 * A's run if it was of the editor's build as it is now; otherwise A reruns
 * next time.
 */
export function swapWithBaseline({ build, latest, baseline }: Comparison): Comparison {
    const latestIsThisBuild = latest !== null && jsonEqual(latest.build, build);
    return {
        build: baseline.build,
        latest: baseline.record,
        baseline: { build, record: latestIsThisBuild ? latest : null, error: null },
    };
}
