import type { TurnSimulationResponse } from '../../../api/types';

type SimulationResultCardProps = {
    result: TurnSimulationResponse;
};

function pct(value: number): string {
    return `${(value * 100).toFixed(1)}%`;
}

export function SimulationResultCard({ result }: SimulationResultCardProps) {
    return (
        <section className="card">
            <h2>Turn Result</h2>
            <p>
                Sample size: <span className="mono">{result.sample_size}</span>
            </p>
            <ul className="metrics-grid">
                <li>Mean: {result.metrics.mean_damage.toFixed(2)}</li>
                <li>Median: {result.metrics.median_damage.toFixed(2)}</li>
                <li>P90: {result.metrics.p90_damage.toFixed(2)}</li>
                <li>P95: {result.metrics.p95_damage.toFixed(2)}</li>
                <li>Max: {result.metrics.max_damage.toFixed(2)}</li>
                <li>Hit rate: {pct(result.metrics.hit_rate)}</li>
                <li>Crit rate: {pct(result.metrics.crit_rate)}</li>
                <li>Zero dmg: {pct(result.metrics.zero_damage_rate)}</li>
            </ul>

            <details className="raw-json">
                <summary>Raw response JSON</summary>
                <pre className="mono">{JSON.stringify(result, null, 2)}</pre>
            </details>
        </section>
    );
}
