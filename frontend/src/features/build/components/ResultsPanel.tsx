import { useState } from 'react';

import type { SourceDamage, TurnMetrics, TurnSimulationResponse } from '../../../api/types';
import { Panel } from '../../../components/ui/Panel';
import { CHART_STATS, NO_VALUE, formatChange, type ChartStatId } from '../acChart';
import { describeDefenses, describeSaves, describeTargetHealth } from '../compile';
import { meanMargin, runLabel, type Baseline, type RunRecord } from '../runs';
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

/** A rate as the results show it: "74.7%". */
export function formatPercent(value: number | null): string {
    return value === null ? NO_VALUE : `${(value * 100).toFixed(1)}%`;
}

/** A turn's damage as the results show it: "19", or "18.5" between whole numbers. */
export function formatTurnDamage(value: number): string {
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

/** The latest average against another run's: "−5.71 vs A (Thief Rogue 4: 16.21)". */
export function Change({ latest, other, against, suffix }: ChangeProps) {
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

/** The average damage per turn, with its 95% margin. */
export function Headline({ response }: { response: TurnSimulationResponse }) {
    const margin = meanMargin(response);
    const turns = response.sample_size.toLocaleString('en-US');
    return (
        <div className="headline">
            <span className="headline-value">{response.metrics.mean_damage.toFixed(2)}</span>
            {margin === null ? null : (
                <span
                    className="headline-margin"
                    title={
                        `With ${turns} turns, the true average is very likely (95%) within ` +
                        `${margin.toFixed(2)} of this. More turns make the margin smaller.`
                    }
                >
                    ±{margin.toFixed(2)}
                </span>
            )}
            <span className="headline-label">average damage per turn</span>
        </div>
    );
}

type Tile = [label: string, value: string, detail: string];

function Tiles({ tiles, label }: { tiles: Tile[]; label: string }) {
    return (
        <dl className="stat-grid" aria-label={label}>
            {tiles.map(([name, value, detail]) => (
                <div className="stat" key={name} title={detail}>
                    <dt>{name}</dt>
                    <dd>{value}</dd>
                    <span className="stat-detail">{detail}</span>
                </div>
            ))}
        </dl>
    );
}

/**
 * The statistics under the headline. Hit and crit chance are per attack roll,
 * and empty without any. The target's saving throws get their own group, when
 * the turn made it save (S11s).
 */
export function StatGrid({ metrics }: { metrics: TurnMetrics }) {
    const perAttack = metrics.hit_rate === null ? 'no attack rolls' : 'per attack';
    const turn: Tile[] = [
        ['Typical turn', formatTurnDamage(metrics.median_damage), 'median'],
        ['Good turn', formatTurnDamage(metrics.p90_damage), '1 turn in 10 does at least this'],
        ['Best turn', String(metrics.max_damage), 'highest single turn'],
        ['Whiffed turns', formatPercent(metrics.zero_damage_rate), 'turns with no damage'],
        ['Hit chance', formatPercent(metrics.hit_rate), perAttack],
        ['Crit chance', formatPercent(metrics.crit_rate), perAttack],
    ];
    const { failed_save_rate: failed, mean_damage_per_save: perSave } = metrics;
    return (
        <>
            <Tiles tiles={turn} label="Turn statistics" />
            {failed !== null && perSave !== null ? (
                <>
                    <h3 className="section-title">Saving throws</h3>
                    <Tiles
                        label="Saving throw statistics"
                        tiles={[
                            ['Failed saves', formatPercent(failed), 'per save, the same at every AC'],
                            ['Damage per save', perSave.toFixed(2), 'after halving and resistances'],
                        ]}
                    />
                </>
            ) : null}
        </>
    );
}

/** "Resistance: piercing" and the like: the change a target's defense made. */
const isDefenseRow = (row: SourceDamage) => row.kind === 'condition';

/** "−8.83" or "+3.62": a defense row's change, with a real minus sign. */
function signedDamage(value: number): string {
    const text = Math.abs(value).toFixed(2);
    return value < 0 ? `−${text}` : `+${text}`;
}

/**
 * Average damage per turn from each source, as bars: what each source rolled,
 * then what the target's defenses changed.
 */
export function DamageBreakdown({ rows }: { rows: SourceDamage[] }) {
    const ordered = [...rows.filter((row) => !isDefenseRow(row)), ...rows.filter(isDefenseRow)];
    const largest = Math.max(...rows.map((row) => Math.abs(row.mean_damage)), 0);
    return (
        <ul className="breakdown">
            {ordered.map((row) => {
                const defense = isDefenseRow(row);
                const width = largest > 0 ? (Math.abs(row.mean_damage) / largest) * 100 : 0;
                const loss = defense && row.mean_damage < 0;
                return (
                    <li
                        key={`${row.kind}:${row.name}`}
                        className={defense ? `breakdown-defense${loss ? ' breakdown-loss' : ''}` : undefined}
                    >
                        <span className="breakdown-name">{row.name}</span>
                        <span className="breakdown-bar" aria-hidden="true">
                            <span style={{ width: `${width}%` }} />
                        </span>
                        <span className="breakdown-value">
                            {defense ? signedDamage(row.mean_damage) : row.mean_damage.toFixed(2)}
                        </span>
                    </li>
                );
            })}
        </ul>
    );
}

type ResultsPanelProps = {
    latest: RunRecord | null;
    previous: RunRecord | null;
    baseline: Baseline | null;
    /** A run is in progress: pinning, swapping and downloading wait for it to finish. */
    busy: boolean;
    onPin: () => void;
    onUnpin: () => void;
    onSwap: () => void;
    /** Save the latest run, and A's, as an HTML report. */
    onDownload: () => void;
    /** Why the last download failed, if it did. */
    downloadError: string | null;
};

export function ResultsPanel({
    latest,
    previous,
    baseline,
    busy,
    onPin,
    onUnpin,
    onSwap,
    onDownload,
    downloadError,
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
    const stat = CHART_STATS[statId];
    const hasMargin = meanMargin(latest.response) !== null;
    const defenses = describeDefenses(latest.request.target_defenses);
    const saves = describeSaves(latest.request.target_saves);
    const health = describeTargetHealth(latest.build, latest.targetHurt);
    const download = (
        <button
            type="button"
            className="button-secondary"
            disabled={busy}
            title={
                busy
                    ? 'Available when this run and its charts finish'
                    : 'Save this run, its build and charts as one HTML file. ' +
                      'Open it in any browser, or print it to save a PDF.'
            }
            onClick={onDownload}
        >
            Download report
        </button>
    );

    return (
        <Panel title="Results" actions={download}>
            {downloadError ? (
                <p className="delta delta-error" role="alert">
                    Couldn't save the report: {downloadError}
                </p>
            ) : null}
            <Headline response={latest.response} />
            <p className="hint">
                {latest.label} vs AC {latest.targetAc}
                {defenses ? ` · ${defenses}` : null}
                {saves ? ` · ${saves}` : null}
                {health ? ` · ${health}` : null} · {sample_size.toLocaleString('en-US')} turns ·{' '}
                {latest.seed === null ? 'random seed' : `seed ${latest.seed}`}
                {hasMargin ? ' · ± is the 95% margin from dice luck' : null}
            </p>
            <Delta latest={latest} previous={previous} baseline={baseline} />
            {pinBar}

            <StatGrid metrics={metrics} />

            <h3 className="section-title">{stat.title}</h3>
            <AcChart
                key={latest.id}
                chart={latest.chart}
                targetAc={latest.targetAc}
                stat={stat}
                onStatChange={setStatId}
                comparison={comparisonSeries(previous, baseline)}
            />

            {breakdown.length > 0 ? (
                <>
                    <h3 className="section-title">Where the damage comes from</h3>
                    <DamageBreakdown rows={breakdown} />
                </>
            ) : null}

            <details className="raw-json">
                <summary>Raw response</summary>
                <pre>{JSON.stringify(latest.response, null, 2)}</pre>
            </details>
        </Panel>
    );
}
