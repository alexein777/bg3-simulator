import type { TurnSimulationResponse } from '../../../api/types';
import { Panel } from '../../../components/ui/Panel';
import type { AcChartData } from '../acChart';
import { AcChart, type PreviousSeries } from './AcChart';

/** A finished run, with the settings it used (the form may have changed since). */
export type RunRecord = {
    /** Increases with every run. */
    id: number;
    response: TurnSimulationResponse;
    label: string;
    targetAc: number;
    seed: number | null;
    /** Damage vs AC, which loads after the run itself. */
    chart: AcChartData;
};

function previousSeries(previous: RunRecord | null): PreviousSeries | null {
    return previous?.chart.status === 'ready'
        ? { label: previous.label, points: previous.chart.points }
        : null;
}

function percent(value: number): string {
    return `${(value * 100).toFixed(1)}%`;
}

function number(value: number): string {
    return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function Delta({ latest, previous }: { latest: RunRecord; previous: RunRecord }) {
    const change = latest.response.metrics.mean_damage - previous.response.metrics.mean_damage;
    const rounded = Math.round(change * 100) / 100;
    const direction = rounded > 0 ? 'up' : rounded < 0 ? 'down' : 'same';
    const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : '±';
    return (
        <p className={`delta delta-${direction}`}>
            {sign}
            {Math.abs(rounded).toFixed(2)} vs previous run ({previous.label}:{' '}
            {previous.response.metrics.mean_damage.toFixed(2)} at AC {previous.targetAc})
        </p>
    );
}

type ResultsPanelProps = {
    latest: RunRecord | null;
    previous: RunRecord | null;
};

export function ResultsPanel({ latest, previous }: ResultsPanelProps) {
    if (latest === null) {
        return (
            <Panel title="Results">
                <p className="empty-state">Run a simulation to see your damage per turn.</p>
            </Panel>
        );
    }

    const { metrics, damage_by_source: breakdown, sample_size } = latest.response;
    const largest = Math.max(...breakdown.map((row) => row.mean_damage), 0);
    const stats: [string, string, string][] = [
        ['Typical turn', number(metrics.median_damage), 'median'],
        ['Good turn', number(metrics.p90_damage), '1 turn in 10 does at least this'],
        ['Best turn', String(metrics.max_damage), 'highest single turn'],
        ['Whiffed turns', percent(metrics.zero_damage_rate), 'turns with no damage'],
        ['Hit chance', percent(metrics.hit_rate), 'per attack'],
        ['Crit chance', percent(metrics.crit_rate), 'per attack'],
    ];

    return (
        <Panel title="Results">
            <div className="headline">
                <span className="headline-value">{metrics.mean_damage.toFixed(2)}</span>
                <span className="headline-label">average damage per turn</span>
            </div>
            <p className="hint">
                {latest.label} vs AC {latest.targetAc} · {sample_size.toLocaleString('en-US')}{' '}
                turns · {latest.seed === null ? 'random seed' : `seed ${latest.seed}`}
            </p>
            {previous ? <Delta latest={latest} previous={previous} /> : null}

            <dl className="stat-grid">
                {stats.map(([label, value, detail]) => (
                    <div className="stat" key={label} title={detail}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                        <span className="stat-detail">{detail}</span>
                    </div>
                ))}
            </dl>

            <h3 className="section-title">Damage vs AC</h3>
            <AcChart
                key={latest.id}
                chart={latest.chart}
                targetAc={latest.targetAc}
                previous={previousSeries(previous)}
            />

            {breakdown.length > 0 ? (
                <>
                    <h3 className="section-title">Where the damage comes from</h3>
                    <ul className="breakdown">
                        {breakdown.map((row) => (
                            <li key={`${row.kind}:${row.name}`}>
                                <span className="breakdown-name">{row.name}</span>
                                <span className="breakdown-bar" aria-hidden="true">
                                    <span
                                        style={{
                                            width: `${largest > 0 ? (row.mean_damage / largest) * 100 : 0}%`,
                                        }}
                                    />
                                </span>
                                <span className="breakdown-value">
                                    {row.mean_damage.toFixed(2)}
                                </span>
                            </li>
                        ))}
                    </ul>
                </>
            ) : null}

            <details className="raw-json">
                <summary>Raw response</summary>
                <pre>{JSON.stringify(latest.response, null, 2)}</pre>
            </details>
        </Panel>
    );
}
