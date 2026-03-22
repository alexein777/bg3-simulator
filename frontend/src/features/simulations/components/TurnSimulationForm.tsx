import { useState, type FormEvent } from 'react';

import { simulateTurns } from '../../../api/client';
import type { TurnSimulationResponse } from '../types';
import { SimulationResultCard } from './SimulationResultCard';

export function TurnSimulationForm() {
    const [iterations, setIterations] = useState(10_000);
    const [targetAc, setTargetAc] = useState(16);
    const [seed, setSeed] = useState('42');

    const [result, setResult] = useState<TurnSimulationResponse | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    async function onSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
        event.preventDefault();
        setError(null);
        setIsSubmitting(true);

        try {
            const payloadSeed = seed.trim() === '' ? null : Number(seed);

            if (payloadSeed !== null && Number.isNaN(payloadSeed)) {
                throw new Error('Seed must be an integer or empty.');
            }

            const response = await simulateTurns({
                iterations,
                target_ac: targetAc,
                seed: payloadSeed,
            });

            setResult(response);
        } catch (submitError: unknown) {
            setResult(null);
            setError(
                submitError instanceof Error
                    ? submitError.message
                    : 'Simulation request failed.',
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <section className="card">
            <h2>Turn Simulation</h2>

            <form onSubmit={onSubmit} className="form-grid">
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

                <button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? 'Running...' : 'Run simulation'}
                </button>
            </form>

            {error ? <p className="error">{error}</p> : null}
            {result ? <SimulationResultCard result={result} /> : null}
        </section>
    );
}
