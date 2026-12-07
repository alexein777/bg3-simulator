// The downloadable report of a run (E1): a static HTML document, rendered once
// by renderReport.tsx. It has no JavaScript. The chart tabs switch with CSS
// alone (report.css), so the file works offline in any browser and prints.
import type { AttackStepRequest, SaveStepRequest, TurnStepRequest } from '../../../api/types';
import { Panel } from '../../../components/ui/Panel';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { DISCLAIMER, RULES_SOURCE_URL, SITE } from '../../../site/config';
import { BUILD, versionText } from '../../../site/version';
import {
    CHART_STAT_LIST,
    NO_VALUE,
    SAVE_STAT_LIST,
    chartGeometry,
    formatChange,
    formatStat,
    plotPoints,
    pointAt,
    type ChartPoint,
    type ChartSize,
    type ChartStat,
    type Statistic,
} from '../acChart';
import {
    attackAbilityNote,
    attackRollsLabel,
    describeDefenses,
    describeSaves,
    describeTargetHealth,
    isAttackStep,
    plannedAttackTitle,
    spellAttack,
    spellSaveDc,
    stepMark,
    summarizeSaveStep,
    summarizeStep,
    weaponLabel,
} from '../compile';
import {
    CUSTOM_SAVE,
    CUSTOM_SPELL,
    isCatalogCast,
    makesAttackRolls,
    offHandWeapon,
    type AttackBonuses,
    type Build,
    type Mark,
    type PlannedAttack,
    type WeaponSlot,
} from '../model';
import {
    REPORT_DATA_ID,
    formatGeneratedAt,
    reportData,
    scriptSafeJson,
    type ReportInput,
} from '../report';
import {
    ABILITIES,
    ABILITY_NAMES,
    abilityModifier,
    formatModifier,
    proficiencyBonus,
    sneakAttackLevels,
} from '../rules';
import type { RunRecord } from '../runs';
import { spellById } from '../spells';
import { weaponById, weaponProperties } from '../weapons';
import { STAT_TABS } from './AcChart';
import { DICE_MODIFIER_LABELS, ROLL_MODE_OPTIONS, SAVE_OUTCOME_LABELS } from './AttackCard';
import {
    ATTACKS_PER_ACTION_LABELS,
    CRIT_LABELS,
    FEAT_TOGGLES,
    FIGHTING_STYLE_LABELS,
} from './CharacterPanel';
import { ChartSvg } from './ChartSvg';
import { Change, DamageBreakdown, Headline, StatGrid } from './ResultsPanel';

/** Drawn twice: one for wide screens and print, one for phones (report.css picks). */
const WIDE: ChartSize = { width: 640, height: 240 };
const NARROW: ChartSize = { width: 340, height: 210 };

const turns = (count: number) => count.toLocaleString('en-US');

function conditions(run: RunRecord): string {
    const saves = run.request.plan.steps.some((step) => !isAttackStep(step));
    return [
        `vs AC ${run.targetAc}`,
        describeDefenses(run.request.target_defenses) ?? 'no resistances',
        // Save bonuses matter only to a turn with saves; non-zero ones are always named.
        describeSaves(run.request.target_saves) ?? (saves ? 'save bonuses +0' : null),
        describeTargetHealth(run.build, run.targetHurt),
        run.allyNextToTarget ? 'an ally next to the target' : 'no ally next to the target',
        `${turns(run.response.sample_size)} turns`,
        run.seed === null ? 'random seed' : `seed ${run.seed}`,
    ]
        .filter((part): part is string => part !== null)
        .join(' · ');
}

export type RunReportProps = {
    input: ReportInput;
    /** The whole stylesheet, inlined so the file stands alone. */
    css: string;
};

export function RunReport({ input, css }: RunReportProps) {
    const { run, baseline, generatedAt } = input;
    return (
        <html lang="en">
            <head>
                <meta charSet="utf-8" />
                <meta name="viewport" content="width=device-width, initial-scale=1" />
                <meta name="generator" content={SITE.name} />
                <title>{`${run.label} vs AC ${run.targetAc} · ${SITE.name} report`}</title>
                <style dangerouslySetInnerHTML={{ __html: css }} />
            </head>
            <body>
                <main className="report">
                    <header className="app-header report-header">
                        <div>
                            <p className="eyebrow">{SITE.name} · Run report</p>
                            <h1>{run.label}</h1>
                            <p className="report-conditions">{conditions(run)}</p>
                            {baseline ? (
                                <p className="report-conditions">
                                    Compared with <strong>A: {baseline.label}</strong>
                                </p>
                            ) : null}
                        </div>
                        <p className="hint">Saved {formatGeneratedAt(generatedAt)}</p>
                    </header>

                    <Panel title="Results">
                        <Headline response={run.response} />
                        {baseline ? (
                            <Change latest={run} other={baseline} against={`A (${baseline.label}`} suffix=")" />
                        ) : null}
                        <StatGrid metrics={run.response.metrics} />
                    </Panel>

                    {baseline ? <Comparison run={run} baseline={baseline} /> : null}
                    <DamageVsAc run={run} baseline={baseline} />

                    {run.response.damage_by_source.length > 0 ? (
                        <Panel title="Where the damage comes from" subtitle="Average damage per turn from each source">
                            <DamageBreakdown rows={run.response.damage_by_source} />
                        </Panel>
                    ) : null}

                    <BuildDetails title={`Build: ${run.label}`} record={run} />
                    {baseline ? <BuildDetails title={`A: ${baseline.label}`} record={baseline} /> : null}

                    <About run={run} hasBaseline={baseline !== null} />
                </main>
                <script
                    type="application/json"
                    id={REPORT_DATA_ID}
                    dangerouslySetInnerHTML={{ __html: scriptSafeJson(reportData(input)) }}
                />
            </body>
        </html>
    );
}

// --- Comparison with A -------------------------------------------------------------

/** "Whiffed turns" is the one statistic where lower is better. */
function changeClass(stat: Statistic, change: number): string {
    if (formatChange(stat, change).startsWith('±')) {
        return 'change-same';
    }
    const better = stat.id === 'whiffed' ? change < 0 : change > 0;
    return better ? 'change-better' : 'change-worse';
}

function Comparison({ run, baseline }: { run: RunRecord; baseline: RunRecord }) {
    // Save rows only when either run made saves; an empty value shows as a dash.
    const saves = [run, baseline].some((record) => record.response.metrics.failed_save_rate !== null);
    const stats: readonly Statistic[] = saves ? [...CHART_STAT_LIST, ...SAVE_STAT_LIST] : CHART_STAT_LIST;
    return (
        <Panel
            title="Compared with A"
            subtitle={`A is ${baseline.label}, run against the same target, seed and turns.`}
        >
            <div className="chart-table report-table">
                <table>
                    <thead>
                        <tr>
                            <th scope="col">Statistic</th>
                            <th scope="col">{run.label}</th>
                            <th scope="col">A</th>
                            <th scope="col">Change</th>
                        </tr>
                    </thead>
                    <tbody>
                        {stats.map((stat) => {
                            const value = stat.value(run.response.metrics);
                            const other = stat.value(baseline.response.metrics);
                            return (
                                <tr key={stat.id}>
                                    <th scope="row">
                                        {stat.column}
                                        <span className="report-row-detail">{stat.description}</span>
                                    </th>
                                    <td>{formatStat(stat, value)}</td>
                                    <td>{formatStat(stat, other)}</td>
                                    {value !== null && other !== null ? (
                                        <td className={changeClass(stat, value - other)}>
                                            {formatChange(stat, value - other)}
                                        </td>
                                    ) : (
                                        <td>{NO_VALUE}</td>
                                    )}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </Panel>
    );
}

// --- Damage vs AC --------------------------------------------------------------------

const CHART_PANEL_TITLE = 'Across target ACs';

function DamageVsAc({ run, baseline }: { run: RunRecord; baseline: RunRecord | null }) {
    const { chart } = run;
    if (chart.status !== 'ready') {
        return (
            <Panel title={CHART_PANEL_TITLE}>
                <p className="chart-placeholder chart-error">
                    {chart.status === 'error'
                        ? `Couldn't chart damage vs AC. ${chart.message}`
                        : "The chart hadn't finished loading when this report was saved."}
                </p>
            </Panel>
        );
    }
    const other = baseline?.chart.status === 'ready' ? baseline.chart.points : null;
    const targetSample = pointAt(chart.points, run.targetAc)?.sampleSize;
    const acs = chart.points.map((point) => point.ac);
    return (
        <Panel
            title={CHART_PANEL_TITLE}
            subtitle={`Each statistic from AC ${Math.min(...acs)} to ${Math.max(...acs)}. Pick one under the chart.`}
        >
            <div className="report-charts">
                {CHART_STAT_LIST.map((stat) => (
                    <StatChart key={stat.id} stat={stat} run={run} points={chart.points} other={other} />
                ))}
                <SegmentedControl
                    name="report-statistic"
                    label="Statistic to chart"
                    hideLabel
                    className="chart-stat-tabs"
                    value="mean"
                    options={STAT_TABS}
                    onChange={() => undefined}
                />
                <div className="chart-legend">
                    <span>
                        <i className="legend-swatch legend-current" /> {run.label}
                    </span>
                    {other && baseline ? (
                        <span>
                            <i className="legend-swatch legend-previous" /> A: {baseline.label}
                        </span>
                    ) : null}
                    <span>
                        <i className="legend-swatch legend-target" /> Your target
                    </span>
                </div>
                <p className="hint">
                    {targetSample === chart.turnsPerAc
                        ? `Every AC uses ${turns(chart.turnsPerAc)} turns.`
                        : `AC ${run.targetAc} is this run${targetSample ? ` (${turns(targetSample)} turns)` : ''}; ` +
                          `the other ACs use ${turns(chart.turnsPerAc)} turns each.`}
                    {baseline && other === null ? " A's chart couldn't be drawn." : ''}
                </p>
                {CHART_STAT_LIST.map((stat) => (
                    <StatTable key={stat.id} stat={stat} run={run} points={chart.points} other={other} />
                ))}
            </div>
        </Panel>
    );
}

type StatViewProps = {
    stat: ChartStat;
    run: RunRecord;
    points: ChartPoint[];
    /** A's chart, if it has one. */
    other: ChartPoint[] | null;
};

/** One statistic's chart; report.css shows the one whose tab is checked. */
function StatChart({ stat, run, points, other }: StatViewProps) {
    const series = plotPoints(points, stat);
    const otherSeries = other ? plotPoints(other, stat) : [];
    const target = pointAt(series, run.targetAc);
    const otherAtTarget = pointAt(otherSeries, run.targetAc);
    if (series.length === 0) {
        return (
            <div className="report-stat report-stat-chart" data-stat={stat.id}>
                <h3 className="section-title">{stat.title}</h3>
                <p className="chart-placeholder">
                    {run.label}'s turn makes no attack rolls, so it has no {stat.readout}.
                </p>
            </div>
        );
    }
    return (
        <div className="report-stat report-stat-chart" data-stat={stat.id}>
            <h3 className="section-title">{stat.title}</h3>
            {target ? (
                <p className="chart-readout">
                    <span className="chart-readout-ac">AC {target.ac} · your target</span>
                    <span>
                        <strong>{formatStat(stat, target.value)}</strong> {stat.readout}
                    </span>
                    {otherAtTarget ? (
                        <span className="chart-readout-previous">
                            {`A ${formatStat(stat, otherAtTarget.value)} ` +
                                `(${formatChange(stat, target.value - otherAtTarget.value)})`}
                        </span>
                    ) : null}
                </p>
            ) : null}
            {[
                { size: WIDE, variant: 'wide' },
                { size: NARROW, variant: 'narrow' },
            ].map(({ size, variant }) => (
                <ChartSvg
                    key={variant}
                    className={`report-chart-${variant}`}
                    geometry={chartGeometry([series, otherSeries], size)}
                    size={size}
                    stat={stat}
                    series={series}
                    other={otherSeries}
                    targetAc={run.targetAc}
                    gradientId={`report-fill-${stat.id}-${variant}`}
                />
            ))}
        </div>
    );
}

/** One statistic at every charted AC, with A and the change when A has a chart. */
function StatTable({ stat, run, points, other }: StatViewProps) {
    return (
        <div className="chart-table report-table report-stat" data-stat={stat.id}>
            <table>
                <caption>{stat.title}</caption>
                <thead>
                    <tr>
                        <th scope="col">AC</th>
                        <th scope="col">{stat.column}</th>
                        {other ? (
                            <>
                                <th scope="col">A</th>
                                <th scope="col">Change</th>
                            </>
                        ) : null}
                    </tr>
                </thead>
                <tbody>
                    {points.map((point) => {
                        const value = stat.value(point.metrics);
                        const compared = other ? pointAt(other, point.ac) : undefined;
                        const otherValue = compared ? stat.value(compared.metrics) : null;
                        return (
                            <tr key={point.ac} className={point.ac === run.targetAc ? 'is-target' : undefined}>
                                <th scope="row">{point.ac}</th>
                                <td>{formatStat(stat, value)}</td>
                                {other ? (
                                    <>
                                        <td>{compared ? formatStat(stat, otherValue) : NO_VALUE}</td>
                                        <td>
                                            {value !== null && otherValue !== null
                                                ? formatChange(stat, value - otherValue)
                                                : NO_VALUE}
                                        </td>
                                    </>
                                ) : null}
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}

// --- The build -------------------------------------------------------------------------

function yesNo(value: boolean): string {
    return value ? 'Yes' : 'No';
}

function listOrNone(items: string[]): string {
    return items.length > 0 ? items.join(', ') : 'None';
}

function WeaponText({ slot }: { slot: WeaponSlot }) {
    const weapon = weaponById(slot.weaponId);
    const details = [`${weapon.dice} ${weapon.damageType}`, weaponProperties(weapon)];
    const extra = slot.extraDamage.map((damage) => `+${damage.amount} ${damage.damageType}`);
    return (
        <>
            <strong>{weaponLabel(weapon, slot)}</strong>
            {` · ${[...details, ...extra].filter(Boolean).join(' · ')}`}
        </>
    );
}

/** What gear and effects add to one group (S12), e.g. "+2 to attack rolls, +1d4 fire on a hit", or "None". */
function bonusesText(bonuses: AttackBonuses, saveDc = 0): string {
    return listOrNone(
        [
            bonuses.attackRoll > 0 ? `${formatModifier(bonuses.attackRoll)} to attack rolls` : null,
            bonuses.attackDie !== 'none' ? `+${bonuses.attackDie} to attack rolls` : null,
            saveDc > 0 ? `spell save DC ${formatModifier(saveDc)}` : null,
            ...bonuses.extraDamage.map((damage) => `+${damage.amount} ${damage.damageType} on a hit`),
        ].filter((part): part is string => part !== null),
    );
}

function offHandText(build: Build) {
    const weapon = offHandWeapon(build);
    if (weapon !== null) {
        return <WeaponText slot={weapon} />;
    }
    return build.offHand.kind === 'shield' ? 'Shield' : 'Empty';
}

function BuildDetails({ title, record }: { title: string; record: RunRecord }) {
    const { build } = record;
    const { character } = build;
    const crit = (CRIT_LABELS as Record<number, string>)[character.critThreshold];
    const features = [
        character.fastHands ? 'Fast Hands (an extra bonus action)' : null,
        character.halflingLuck ? 'Halfling Luck (natural 1s are rerolled)' : null,
        character.agonisingBlast ? 'Agonising Blast (Charisma on each Eldritch Blast beam)' : null,
    ].filter((feature): feature is string => feature !== null);
    const casts = build.turn.attacks.some((attack) => attack.kind === 'spell');
    const spell = spellAttack(build);
    const feats = FEAT_TOGGLES.filter(({ feat }) => character.feats[feat]).map(({ label }) => label);

    return (
        <Panel
            title={title}
            subtitle={`Level ${character.level} · Proficiency ${formatModifier(proficiencyBonus(character.level))}`}
        >
            <h3 className="section-title">Ability scores</h3>
            <dl className="stat-grid">
                {ABILITIES.map((ability) => (
                    <div className="stat" key={ability}>
                        <dt>{ABILITY_NAMES[ability]}</dt>
                        <dd>{character.abilities[ability]}</dd>
                        <span className="stat-detail">
                            {formatModifier(abilityModifier(character.abilities[ability]))} modifier
                        </span>
                    </div>
                ))}
            </dl>
            <p className="hint">{attackAbilityNote(build)}</p>

            <h3 className="section-title">Class features and feats</h3>
            <dl className="report-facts">
                <dt>Sneak Attack</dt>
                <dd>
                    {character.sneakAttackDice > 0
                        ? `${character.sneakAttackDice}d6 (${sneakAttackLevels(character.sneakAttackDice)})`
                        : 'None'}
                </dd>
                <dt>Attacks per Attack action</dt>
                <dd>{ATTACKS_PER_ACTION_LABELS[character.attacksPerAction - 1]}</dd>
                <dt>Critical hits on</dt>
                <dd>{crit ?? `${character.critThreshold}–20`}</dd>
                <dt>Fighting style</dt>
                <dd>{FIGHTING_STYLE_LABELS[character.fightingStyle]}</dd>
                {casts ? (
                    <>
                        <dt>Spellcasting ability</dt>
                        <dd>
                            {`${ABILITY_NAMES[character.spellcastingAbility]}: spell attacks ` +
                                `${formatModifier(spell.bonus)} to hit, spell save DC ${spellSaveDc(build)}`}
                        </dd>
                    </>
                ) : null}
                <dt>Other features</dt>
                <dd>{listOrNone(features)}</dd>
                <dt>Feats</dt>
                <dd>{listOrNone(feats)}</dd>
            </dl>

            <h3 className="section-title">Equipment</h3>
            <dl className="report-facts">
                <dt>Main hand</dt>
                <dd>
                    <WeaponText slot={build.mainHand} />
                </dd>
                <dt>Off hand</dt>
                <dd>{offHandText(build)}</dd>
            </dl>

            <h3 className="section-title">Other bonuses</h3>
            <dl className="report-facts">
                <dt>Weapon attacks</dt>
                <dd>{bonusesText(build.bonuses.weapons)}</dd>
                <dt>Spells</dt>
                <dd>{bonusesText(build.bonuses.spells, build.bonuses.spells.saveDc)}</dd>
            </dl>

            <h3 className="section-title">Turn</h3>
            <dl className="report-facts">
                <dt>Action Surge</dt>
                <dd>{yesNo(build.turn.actionSurge)}</dd>
                <dt>Blessed (+1d4 to attack rolls)</dt>
                <dd>{yesNo(build.turn.blessed)}</dd>
                <dt>Mark on the target</dt>
                <dd>{MARK_FACTS[build.turn.mark]}</dd>
            </dl>
            <TurnAttacks record={record} />
        </Panel>
    );
}

const MARK_FACTS: Record<Mark, string> = {
    none: 'None',
    hex: 'Hex (+1d6 necrotic on every hit from an attack roll)',
    hunters_mark: "Hunter's Mark (+1d6 of the weapon's type on every weapon hit)",
};

const ROLL_MODE_LABELS = Object.fromEntries(ROLL_MODE_OPTIONS.map((option) => [option.value, option.label]));

/**
 * The attacks in order, as the app's cards show them. What each one rolls is
 * read back from the request that ran, so it's exactly what was simulated.
 */
function TurnAttacks({ record }: { record: RunRecord }) {
    const { build } = record;
    const steps: TurnStepRequest[] = record.request.plan.steps;
    if (steps.length !== build.turn.attacks.length) {
        throw new Error("The run's build and request list different attacks");
    }
    const firstSneakAttack = steps.findIndex(
        (step) => isAttackStep(step) && step.attack.once_per_turn_damage.length > 0,
    );
    if (steps.length === 0) {
        return <p className="empty-state">No attacks.</p>;
    }
    return (
        <>
            {firstSneakAttack >= 0 ? (
                <p className="hint">Sneak Attack: once per turn, on the first eligible attack that hits.</p>
            ) : null}
            <ol className="attack-list">
                {steps.map((step, index) => {
                    const attack = build.turn.attacks[index];
                    return (
                        <li className="attack-card" key={attack.id}>
                            <div className="attack-card-header">
                                <span className="attack-index">{index + 1}</span>
                                <div className="attack-title">
                                    <strong>{plannedAttackTitle(build, attack)}</strong>
                                    <span className={step.cost.kind === 'action' ? 'cost cost-action' : 'cost cost-bonus'}>
                                        {step.cost.kind === 'action' ? 'Action' : 'Bonus action'}
                                    </span>
                                </div>
                            </div>
                            {isAttackStep(step) ? (
                                <AttackStepText
                                    step={step}
                                    attack={attack}
                                    sneakAttackFirst={index === firstSneakAttack}
                                />
                            ) : (
                                <SaveStepText step={step} attack={attack} />
                            )}
                        </li>
                    );
                })}
            </ol>
        </>
    );
}

function AttackStepText({
    step,
    attack,
    sneakAttackFirst,
}: {
    step: AttackStepRequest;
    attack: PlannedAttack;
    sneakAttackFirst: boolean;
}) {
    const summary = summarizeStep(step);
    const mode = step.attack.spec.mode;
    const rolls = makesAttackRolls(attack) ? attackRollsLabel(attack, summary.attackRolls) : null;
    return (
        <>
            <p className="attack-summary">
                <strong>{summary.toHit}</strong> to hit · {summary.damage}
            </p>
            <ul className="chips">
                {rolls ? <li className="chip chip-gold">{rolls}</li> : null}
                {attack.kind === 'spell' && attack.spellId === CUSTOM_SPELL ? (
                    <li className="chip">Custom spell attack</li>
                ) : null}
                {castSlot(attack) !== null ? <li className="chip">Level {castSlot(attack)} slot</li> : null}
                {mode !== 'normal' ? <li className="chip">{ROLL_MODE_LABELS[mode]}</li> : null}
                {stepMark(step) ? <li className="chip chip-gold">{stepMark(step)} +1d6</li> : null}
                {summary.sneakAttack ? (
                    <li className="chip chip-gold">
                        Sneak Attack {summary.sneakAttack} {sneakAttackFirst ? 'on a hit' : 'if not used yet'}
                    </li>
                ) : null}
                {summary.critRange ? <li className="chip">Crits on {summary.critRange}</li> : null}
                {summary.diceModifiers.map((modifier) => (
                    <li className="chip" key={modifier}>
                        {DICE_MODIFIER_LABELS[modifier]}
                    </li>
                ))}
            </ul>
        </>
    );
}

/** The slot a leveled catalog spell is cast with, or null for anything else. */
function castSlot(attack: PlannedAttack): number | null {
    if (!isCatalogCast(attack)) {
        return null;
    }
    const spell = spellById(attack.spellId);
    return spell.level > 0 ? (attack.slot ?? spell.level) : null;
}

function SaveStepText({ step, attack }: { step: SaveStepRequest; attack: PlannedAttack }) {
    const slot = castSlot(attack);
    const summary = summarizeSaveStep(step);
    return (
        <>
            <p className="attack-summary">
                <strong>DC {summary.dc}</strong> {summary.ability} save · {summary.damage}
            </p>
            <ul className="chips">
                <li className="chip">
                    {attack.kind === 'spell' && attack.spellId === CUSTOM_SAVE ? 'Custom saving throw spell' : 'Saving throw'}
                </li>
                <li className="chip">{SAVE_OUTCOME_LABELS[summary.onSuccess]} on a success</li>
                {slot !== null ? <li className="chip">Level {slot} slot</li> : null}
            </ul>
        </>
    );
}

// --- About -------------------------------------------------------------------------------

function About({ run, hasBaseline }: { run: RunRecord; hasBaseline: boolean }) {
    return (
        <Panel title="About these numbers">
            <ul className="report-notes">
                <li>
                    Every number comes from simulating {turns(run.response.sample_size)} turns with
                    random dice. The ± after the average is its 95% margin from dice luck: the true
                    average is very likely within it. More turns make it smaller.
                </li>
                <li>
                    {run.seed === null
                        ? 'No seed was set, so running this build again gives slightly different numbers.'
                        : `Seed ${run.seed}: running this build again with the same seed and settings ` +
                          "repeats these numbers exactly, as long as the simulator's rules haven't changed."}
                </li>
                {hasBaseline ? (
                    <li>
                        A ran under the same target, seed and turns. A shared seed cancels much of the
                        dice luck when both builds roll the same dice, so small differences between
                        similar builds are more reliable than the ± suggests.
                    </li>
                ) : null}
                <li>
                    Rules follow Baldur's Gate 3 where its behavior is documented, as researched on{' '}
                    <a href={RULES_SOURCE_URL}>bg3.wiki</a>, the community wiki. Not every game mechanic is
                    modeled.
                </li>
                <li>
                    Made with {SITE.name}. {versionText(BUILD)}.
                </li>
            </ul>
            <p className="disclaimer">{DISCLAIMER}</p>
        </Panel>
    );
}
