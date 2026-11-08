import type { FormEvent } from 'react';

import type { TurnSimulationRequest } from '../../../api/types';
import { Panel } from '../../../components/ui/Panel';
import { SelectField } from '../../../components/ui/SelectField';
import { ITERATION_PRESETS, type RunSettings } from '../model';
import type { BuildIssue } from '../validate';

const PRECISION_OPTIONS = ITERATION_PRESETS.map((preset) => ({
    value: String(preset.value),
    label: preset.label,
}));

type RunPanelProps = {
    settings: RunSettings;
    onChange: (settings: RunSettings) => void;
    issues: BuildIssue[];
    /** The request a run would send, or null while the build has issues. */
    request: TurnSimulationRequest | null;
    running: boolean;
    error: string | null;
    onRun: () => void;
};

export function RunPanel({
    settings,
    onChange,
    issues,
    request,
    running,
    error,
    onRun,
}: RunPanelProps) {
    function onSubmit(event: FormEvent<HTMLFormElement>): void {
        event.preventDefault();
        onRun();
    }

    return (
        <Panel title="Simulation">
            <form className="run-form" onSubmit={onSubmit}>
                <SelectField
                    id="precision"
                    label="Precision"
                    value={String(settings.iterations)}
                    options={PRECISION_OPTIONS}
                    onChange={(value) => onChange({ ...settings, iterations: Number(value) })}
                />
                <details className="advanced">
                    <summary>Advanced</summary>
                    <div className="field">
                        <label htmlFor="seed">Seed</label>
                        <input
                            id="seed"
                            type="text"
                            inputMode="numeric"
                            value={settings.seed}
                            placeholder="Blank for a random run"
                            onChange={(event) => onChange({ ...settings, seed: event.target.value })}
                        />
                        <p className="hint">
                            The same seed and build always give the same result.
                        </p>
                    </div>
                    {request ? (
                        <details className="raw-json">
                            <summary>Request sent to the engine</summary>
                            <pre>{JSON.stringify(request, null, 2)}</pre>
                        </details>
                    ) : null}
                </details>

                {issues.length > 0 ? (
                    <div className="issues" role="status">
                        <p>Fix these to run:</p>
                        <ul>
                            {issues.map((issue, index) => (
                                <li key={index}>{issue.message}</li>
                            ))}
                        </ul>
                    </div>
                ) : null}

                <button type="submit" className="run-button" disabled={running || issues.length > 0}>
                    {running ? 'Simulating…' : 'Run simulation'}
                </button>
                {error ? (
                    <p className="issue" role="alert">
                        {error}
                    </p>
                ) : null}
            </form>
        </Panel>
    );
}
