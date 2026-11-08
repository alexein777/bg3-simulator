import { useState } from 'react';

import { Panel } from '../../../components/ui/Panel';
import { CHART_STATS, formatChange, type ChartStatId } from '../acChart';
import { runLabel, type Baseline, type RunRecord } from '../runs';
import { AcChart, type ComparisonSeries } from './AcChart';

/** A pinned A takes the previous run's place in the chart and the delta. */
function comparisonSeries(
    previous: RunRecord | null,
    baseline: Baseline | null,
): ComparisonSeries | null {
    if (baseline !== null) {
        const chart = baseline.record?.chart;
        return chart?.status === 'ready'
            ? { legend: `A: ${runLabel(baseline.build)}`, name: 'A', points: chart.points }
            : null;
    }
    return previous?.chart.status === 'ready'
        ? { legend: `Previous run (${previous.label})`, name: 'Previous run', points: previous.chart.points }
        : null;
}

function percent(value: number): string {
    return `${(value * 100).toFixed(1)}%`;
}

function number(value: number): string {
    return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

type DeltaProps = { latest: RunRecord; previous: RunRecord | null; baseline: Baseline | null };

/** The latest average against A (same conditions) or, without A, the previous run. */
function Delta({ latest, previous, baseline }: DeltaProps) {
    if (baseline !== null) {
        const label = runLabel(baseline.build);
        if (baseline.error !== null) {
            return (
                <p className="delta delta-error">
                    Couldn't run A ({label}): {baseline.error}
                </p>
            );
        }
        if (baseline.record === null) {
            return <p className="delta delta-same">Running A ({label})…</p>;
        }
        return <Change latest={latest} other={baseline.record} against={`A (${label}`} suffix=")" />;
    }
    if (previous === null) {
        return null;
    }
    return (
        <Change
            latest={latest}
            other={previous}
            against={`previous run (${previous.label}`}
            suffix={` at AC ${previous.targetAc})`}
        />
    );
}

type ChangeProps = { latest: RunRecord; other: RunRecord; against: string; suffix: string };

function Change({ latest, other, against, suffix }: ChangeProps) {
    const otherMean = other.response.metrics.mean_damage;
    const change = latest.response.metrics.mean_damage - otherMean;
    const rounded = Math.round(change * 100) / 100;
    const direction = rounded > 0 ? 'up' : rounded < 0 ? 'down' : 'same';
    return (
        <p className={`delta delta-${direction}`}>
            {`${formatChange(CHART_STATS.mean, change)} vs ${against}: ${otherMean.toFixed(2)}${suffix}`}
        </p>
    );
}

type PinBarProps = {
    latest: RunRecord | null;
    baseline: Baseline | null;
    busy: boolean;
    onPin: () => void;
    onUnpin: () => void;
    onSwap: () => void;
};

function PinBar({ latest, baseline, busy, onPin, onUnpin, onSwap }: PinBarProps) {
    if (baseline !== null) {
        return (
            <div className="pin-bar">
                <span className="pin-label">
                    Comparing with <strong>A: {runLabel(baseline.build)}</strong>
                </span>
                <button
                    type="button"
                    className="button-secondary"
                    title="Load A into the editor, and pin the current build as A"
                    disabled={busy}
                    onClick={onSwap}
                >
                    Swap with A
                </button>
                <button type="button" className="link-button" disabled={busy} onClick={onUnpin}>
                    Unpin
                </button>
            </div>
        );
    }
    if (latest === null) {
        return null;
    }
    return (
        <div className="pin-bar">
            <button type="button" className="button-secondary" disabled={busy} onClick={onPin}>
                Pin as A
            </button>
            <span className="hint">Keep this build as A, and compare your next runs with it.</span>
        </div>
    );
}

type ResultsPanelProps = {
    latest: RunRecord | null;
    previous: RunRecord | null;
    baseline: Baseline | null;
    /** A run is in progress: pinning and swapping wait for it to finish. */
    busy: boolean;
    onPin: () => void;
    onUnpin: () => void;
    onSwap: () => void;
};

export function ResultsPanel({
    latest,
    previous,
    baseline,
    busy,
    onPin,
    onUnpin,
    onSwap,
}: ResultsPanelProps) {
    const [statId, setStatId] = useState<ChartStatId>('mean');
    const pinBar = (
        <PinBar
            latest={latest}
            baseline={baseline}
            busy={busy}
            onPin={onPin}
            onUnpin={onUnpin}
            onSwap={onSwap}
        />
    );

    if (latest === null) {
        return (
            <Panel title="Results">
                <p className="empty-state">Run a simulation to see your damage per turn.</p>
                {pinBar}
            </Panel>
        );
    }

    const { metrics, damage_by_source: breakdown, sample_size } = latest.response;
    const largest = Math.max(...breakdown.map((row) => row.mean_damage), 0);
    const stats: [ChartStatId, string, string, string][] = [
        ['median', 'Typical turn', number(metrics.median_damage), 'median'],
        ['p90', 'Good turn', number(metrics.p90_damage), '1 turn in 10 does at least this'],
        ['max', 'Best turn', String(metrics.max_damage), 'highest single turn'],
        ['whiffed', 'Whiffed turns', percent(metrics.zero_damage_rate), 'turns with no damage'],
        ['hit', 'Hit chance', percent(metrics.hit_rate), 'per attack'],
        ['crit', 'Crit chance', percent(metrics.crit_rate), 'per attack'],
    ];
    const stat = CHART_STATS[statId];

    return (
        <Panel title="Results">
            <button
                type="button"
                className="headline"
                aria-pressed={statId === 'mean'}
                onClick={() => setStatId('mean')}
            >
                <span className="headline-value">{metrics.mean_damage.toFixed(2)}</span>
                <span className="headline-label">average damage per turn</span>
            </button>
            <p className="hint">
                {latest.label} vs AC {latest.targetAc} · {sample_size.toLocaleString('en-US')}{' '}
                turns · {latest.seed === null ? 'random seed' : `seed ${latest.seed}`}
            </p>
            <Delta latest={latest} previous={previous} baseline={baseline} />
            {pinBar}

            <div className="stat-grid" role="group" aria-label="Chart a statistic">
                {stats.map(([id, label, value, detail]) => (
                    <button
                        type="button"
                        className="stat"
                        key={id}
                        title={detail}
                        aria-pressed={statId === id}
                        onClick={() => setStatId(id)}
                    >
                        <span className="stat-label">{label}</span>
                        <span className="stat-value">{value}</span>
                        <span className="stat-detail">{detail}</span>
                    </button>
                ))}
            </div>
            <p className="hint">Tap the average or a stat to chart it against AC.</p>

            <h3 className="section-title">{stat.title}</h3>
            <AcChart
                key={latest.id}
                chart={latest.chart}
                targetAc={latest.targetAc}
                stat={stat}
                comparison={comparisonSeries(previous, baseline)}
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
