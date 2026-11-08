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
import { validateSimulation } from '../validate';
import { ApiStatus } from './ApiStatus';
import { CharacterPanel } from './CharacterPanel';
import { EquipmentPanel } from './EquipmentPanel';
import { ResultsPanel, type RunRecord } from './ResultsPanel';
import { RunPanel } from './RunPanel';
import { TargetPanel } from './TargetPanel';
import { TurnPanel } from './TurnPanel';
import type { BuildUpdater } from './types';

type Runs = { latest: RunRecord | null; previous: RunRecord | null };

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
        return {
            status: 'error',
            message: chartError instanceof Error ? chartError.message : 'Chart request failed.',
        };
    }
}

export function BuildSimulator() {
    const [build, setBuild] = useState<Build>(THIEF_ROGUE.build);
    const [scenario, setScenario] = useState<Scenario>(DEFAULT_SCENARIO);
    const [settings, setSettings] = useState<RunSettings>(DEFAULT_RUN_SETTINGS);
    const [runs, setRuns] = useState<Runs>({ latest: null, previous: null });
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

    async function run(): Promise<void> {
        if (request === null || running) {
            return;
        }
        setRunning(true);
        setError(null);
        try {
            const response = await simulateTurns(request);
            const id = nextRunId.current++;
            const record: RunRecord = {
                id,
                response,
                label: build.character.name.trim() || 'Your build',
                targetAc: request.target_ac,
                seed: request.seed,
                chart: { status: 'loading' },
            };
            setRuns((current) => ({ latest: record, previous: current.latest }));

            const chart = await loadChart(request, response);
            setRuns((current) =>
                current.latest?.id === id
                    ? { ...current, latest: { ...current.latest, chart } }
                    : current,
            );
        } catch (runError: unknown) {
            setError(runError instanceof Error ? runError.message : 'Simulation request failed.');
        } finally {
            setRunning(false);
        }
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
                        <ResultsPanel latest={runs.latest} previous={runs.previous} />
                    </div>
                </aside>
            </div>
        </div>
    );
}
