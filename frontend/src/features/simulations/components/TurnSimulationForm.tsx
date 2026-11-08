import { useState, type FormEvent } from 'react';

import { simulateTurns } from '../../../api/client';
import {
    createDefaultStep,
    normalizeStepsForPayload,
    removeAt,
    replaceAt,
    validatePlan,
} from '../plan';
import type { TurnBudgetSpecRequest, TurnSimulationResponse, TurnStepRequest } from '../../../api/types';
import { BudgetEditor } from './BudgetEditor';
import { PlanSummary } from './PlanSummary';
import { SimulationResultCard } from './SimulationResultCard';
import { TurnStepEditor } from './TurnStepEditor';

export function TurnSimulationForm() {
    const [iterations, setIterations] = useState(10_000);
    const [targetAc, setTargetAc] = useState(16);
    const [seed, setSeed] = useState('42');
    const [budgetSpec, setBudgetSpec] = useState<TurnBudgetSpecRequest>({
        actions: 1,
        bonus_actions: 1,
    });
    const [steps, setSteps] = useState<TurnStepRequest[]>([createDefaultStep(1)]);

    const [result, setResult] = useState<TurnSimulationResponse | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const validationError = validatePlan(steps, budgetSpec);
    const canSubmit = !isSubmitting && validationError === null;

    async function onSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
        event.preventDefault();
        setError(null);

        if (validationError) {
            setError(validationError);
            return;
        }

        const payloadSeed = seed.trim() === '' ? null : Number(seed);
        if (payloadSeed !== null && !Number.isInteger(payloadSeed)) {
            setError('Seed must be an integer or empty.');
            return;
        }

        setIsSubmitting(true);
        try {
            const response = await simulateTurns({
                iterations,
                target_ac: targetAc,
                seed: payloadSeed,
                budget_spec: budgetSpec,
                plan: { steps: normalizeStepsForPayload(steps) },
            });
            setResult(response);
        } catch (submitError: unknown) {
            setResult(null);
            setError(
                submitError instanceof Error ? submitError.message : 'Simulation request failed.',
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <section className="card">
            <h2>Turn Simulation</h2>

            <form onSubmit={onSubmit} className="form-grid">
                <BudgetEditor budget={budgetSpec} onChange={setBudgetSpec} />

                <section className="subsection">
                    <div className="subsection-header">
                        <h3>Turn Steps</h3>
                        <button
                            type="button"
                            className="button-secondary"
                            onClick={() =>
                                setSteps((current) => [
                                    ...current,
                                    createDefaultStep(current.length + 1),
                                ])
                            }
                        >
                            + Add step
                        </button>
                    </div>

                    {steps.map((step, stepIndex) => (
                        <TurnStepEditor
                            key={`step-${stepIndex}`}
                            step={step}
                            stepIndex={stepIndex}
                            canRemove={steps.length > 1}
                            onChange={(updated) =>
                                setSteps((current) => replaceAt(current, stepIndex, () => updated))
                            }
                            onRemove={() => setSteps((current) => removeAt(current, stepIndex))}
                        />
                    ))}
                </section>

                <section className="subsection">
                    <h3>Simulation Settings</h3>
                    <div className="inline-grid-3">
                        <label htmlFor="iterations">
                            Iterations
                            <input
                                id="iterations"
                                type="number"
                                value={iterations}
                                min={1}
                                max={2_000_000}
                                onChange={(event) => setIterations(Number(event.target.value))}
                            />
                        </label>

                        <label htmlFor="target-ac">
                            Target AC
                            <input
                                id="target-ac"
                                type="number"
                                value={targetAc}
                                min={1}
                                max={40}
                                onChange={(event) => setTargetAc(Number(event.target.value))}
                            />
                        </label>

                        <label htmlFor="seed">
                            Seed (optional)
                            <input
                                id="seed"
                                type="text"
                                value={seed}
                                onChange={(event) => setSeed(event.target.value)}
                                placeholder="42"
                            />
                        </label>
                    </div>
                </section>

                <PlanSummary steps={steps} budget={budgetSpec} validationError={validationError} />

                <button type="submit" disabled={!canSubmit}>
                    {isSubmitting ? 'Running...' : 'Run simulation'}
                </button>
            </form>

            {error ? <p className="error">{error}</p> : null}
            {result ? <SimulationResultCard result={result} /> : null}
        </section>
    );
}
