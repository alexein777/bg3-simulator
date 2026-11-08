import { useCallback, useEffect, useRef, useState } from 'react';

import { simulateTurns, sweepAc } from '../../../api/client';
import type { TurnSimulationRequest, TurnSimulationResponse } from '../../../api/types';
import { chartPoints, sweepRequestFor, type AcChartData } from '../acChart';
import { buildRequest } from '../compile';
import {
    DEFAULT_RUN_SETTINGS,
    DEFAULT_SCENARIO,
    type Build,
    type RunSettings,
    type Scenario,
} from '../model';
import { PRESETS, THIEF_ROGUE } from '../presets';
import {
    baselineNeedsRun,
    newRunRecord,
    pinBaseline,
    swapWithBaseline,
    type Baseline,
    type RunRecord,
} from '../runs';
import { validateSimulation } from '../validate';
import { ApiStatus } from './ApiStatus';
import { CharacterPanel } from './CharacterPanel';
import { EquipmentPanel } from './EquipmentPanel';
import { ResultsPanel } from './ResultsPanel';
import { RunPanel } from './RunPanel';
import { TargetPanel } from './TargetPanel';
import { TurnPanel } from './TurnPanel';
import type { BuildUpdater } from './types';

type Runs = { latest: RunRecord | null; previous: RunRecord | null };

function messageOf(error: unknown, fallback: string): string {
    return error instanceof Error ? error.message : fallback;
}

/** Sweep the other charted ACs; the run itself is the target AC's point. */
async function loadChart(
    request: TurnSimulationRequest,
    response: TurnSimulationResponse,
): Promise<AcChartData> {
    const sweep = sweepRequestFor(request);
    try {
        const result = await sweepAc(sweep);
        const target = {
            ac: request.target_ac,
            sampleSize: response.sample_size,
            metrics: response.metrics,
        };
        return {
            status: 'ready',
            points: chartPoints(result.rows, target),
            turnsPerAc: sweep.iterations,
        };
    } catch (chartError: unknown) {
        return { status: 'error', message: messageOf(chartError, 'Chart request failed.') };
    }
}

export function BuildSimulator() {
    const [build, setBuild] = useState<Build>(THIEF_ROGUE.build);
    const [scenario, setScenario] = useState<Scenario>(DEFAULT_SCENARIO);
    const [settings, setSettings] = useState<RunSettings>(DEFAULT_RUN_SETTINGS);
    const [runs, setRuns] = useState<Runs>({ latest: null, previous: null });
    const [baseline, setBaseline] = useState<Baseline | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [running, setRunning] = useState(false);

    const resultsRef = useRef<HTMLDivElement>(null);
    const nextRunId = useRef(1);
    const latestRunId = runs.latest?.id;

    // On narrow screens the results sit below everything else: bring a new run
    // into view (once; its chart arriving later doesn't scroll again).
    useEffect(() => {
        if (latestRunId !== undefined) {
            resultsRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
        }
    }, [latestRunId]);

    const update: BuildUpdater = useCallback((change) => setBuild(change), []);
    const issues = validateSimulation(build, scenario, settings);
    const request = issues.length === 0 ? buildRequest(build, scenario, settings) : null;

    /**
     * Rerun the pinned build A under this run's target and settings (D10),
     * unless its last run already used exactly that request. Returns A's new
     * run, if there is one, so its chart can load after B's.
     */
    async function runBaseline(pinned: Baseline): Promise<RunRecord | null> {
        const update = (change: Partial<Baseline>) =>
            setBaseline((current) => (current?.build === pinned.build ? { ...current, ...change } : current));

        const issues = validateSimulation(pinned.build, scenario, settings);
        if (issues.length > 0) {
            update({ record: null, error: issues[0].message });
            return null;
        }
        const pinnedRequest = buildRequest(pinned.build, scenario, settings);
        if (!baselineNeedsRun(pinned, pinnedRequest)) {
            return null;
        }
        update({ record: null, error: null });
        try {
            const response = await simulateTurns(pinnedRequest);
            const record = newRunRecord(nextRunId.current++, pinned.build, pinnedRequest, response);
            update({ record });
            return record;
        } catch (baselineError: unknown) {
            update({ error: messageOf(baselineError, 'Simulation request failed.') });
            return null;
        }
    }

    async function run(): Promise<void> {
        if (request === null || running) {
            return;
        }
        setRunning(true);
        setError(null);
        try {
            const response = await simulateTurns(request);
            const record = newRunRecord(nextRunId.current++, build, request, response);
            setRuns((current) => ({ latest: record, previous: current.latest }));
            const baselineRun = baseline === null ? null : await runBaseline(baseline);

            const chart = await loadChart(request, response);
            setRuns((current) =>
                current.latest?.id === record.id
                    ? { ...current, latest: { ...current.latest, chart } }
                    : current,
            );
            if (baselineRun !== null) {
                const baselineChart = await loadChart(baselineRun.request, baselineRun.response);
                setBaseline((current) =>
                    current?.record?.id === baselineRun.id
                        ? { ...current, record: { ...current.record, chart: baselineChart } }
                        : current,
                );
            }
        } catch (runError: unknown) {
            setError(messageOf(runError, 'Simulation request failed.'));
        } finally {
            setRunning(false);
        }
    }

    function pin(): void {
        if (runs.latest !== null) {
            setBaseline(pinBaseline(runs.latest));
        }
    }

    function swap(): void {
        if (baseline === null) {
            return;
        }
        const swapped = swapWithBaseline({ build, latest: runs.latest, baseline });
        setBuild(swapped.build);
        setBaseline(swapped.baseline);
        setRuns((current) => ({ ...current, latest: swapped.latest }));
    }

    return (
        <div className="app">
            <header className="app-header">
                <div>
                    <p className="eyebrow">BG3 Simulator</p>
                    <h1>Damage per turn</h1>
                </div>
                <ApiStatus />
            </header>

            <nav className="presets" aria-label="Example builds">
                <span className="hint">Start from an example:</span>
                {PRESETS.map((preset) => (
                    <button
                        key={preset.id}
                        type="button"
                        className="chip-button"
                        title={preset.description}
                        onClick={() => setBuild(preset.build)}
                    >
                        {preset.label}
                    </button>
                ))}
            </nav>

            <div className="layout">
                <div className="column">
                    <CharacterPanel build={build} update={update} />
                    <EquipmentPanel build={build} update={update} />
                    <TurnPanel build={build} scenario={scenario} issues={issues} update={update} />
                </div>
                <aside className="column column-sticky">
                    <TargetPanel scenario={scenario} onChange={setScenario} />
                    <RunPanel
                        settings={settings}
                        onChange={setSettings}
                        issues={issues}
                        request={request}
                        running={running}
                        error={error}
                        onRun={() => void run()}
                    />
                    <div ref={resultsRef}>
                        <ResultsPanel
                            latest={runs.latest}
                            previous={runs.previous}
                            baseline={baseline}
                            busy={running}
                            onPin={pin}
                            onUnpin={() => setBaseline(null)}
                            onSwap={swap}
                        />
                    </div>
                </aside>
            </div>
        </div>
    );
}
