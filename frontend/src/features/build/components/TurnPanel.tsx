import { Panel } from '../../../components/ui/Panel';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { ToggleField } from '../../../components/ui/ToggleField';
import type { Build, Mark, Scenario, TurnResources } from '../model';
import { firstSneakAttackId } from '../compile';
import {
    addAttack,
    addSpell,
    canAddAttack,
    canAddSpell,
    fillTurn,
    offHandWeapon,
    setAllRollModes,
    turnResources,
    updateTurn,
} from '../model';
import type { BuildIssue } from '../validate';
import { AttackCard, ROLL_MODE_OPTIONS } from './AttackCard';
import type { BuildUpdater } from './types';

type PipsProps = {
    label: string;
    used: number;
    available: number;
    shape: 'action' | 'bonus';
    detail?: string;
};

/** BG3-style resource pips: filled when used, hollow when free, red when over. */
function Pips({ label, used, available, shape, detail }: PipsProps) {
    const total = Math.max(used, available);
    return (
        <div className="pips" role="img" aria-label={`${label}: ${used} of ${available} used`}>
            <span className="pips-label">{label}</span>
            <span className="pips-row" aria-hidden="true">
                {Array.from({ length: total }, (_, i) => (
                    <span
                        key={i}
                        className={`pip pip-${shape}${i < used ? ' used' : ''}${i >= available ? ' over' : ''}`}
                    />
                ))}
            </span>
            <span className="pips-count">
                {used}/{available}
                {detail ? ` · ${detail}` : ''}
            </span>
        </div>
    );
}

/** e.g. "2 attacks per Attack action · 1 Extra Attack left". */
function actionDetail(resources: TurnResources, attacksPerAction: number): string | undefined {
    const parts = [
        attacksPerAction > 1 ? `${attacksPerAction} attacks per Attack action` : null,
        resources.extraAttacksLeft > 0
            ? `${resources.extraAttacksLeft} Extra Attack${resources.extraAttacksLeft > 1 ? 's' : ''} left`
            : null,
    ].filter((part): part is string => part !== null);
    return parts.length > 0 ? parts.join(' · ') : undefined;
}

function ResourceMeter({
    resources,
    attacksPerAction,
}: {
    resources: TurnResources;
    attacksPerAction: number;
}) {
    return (
        <div className="resource-meter">
            <Pips
                label="Actions"
                shape="action"
                used={resources.usedActions}
                available={resources.actions}
                detail={actionDetail(resources, attacksPerAction)}
            />
            <Pips
                label="Bonus actions"
                shape="bonus"
                used={resources.usedBonusActions}
                available={resources.bonusActions}
            />
        </div>
    );
}

const MARK_OPTIONS: { value: Mark; label: string; title: string }[] = [
    { value: 'none', label: 'None', title: 'No mark on the target' },
    { value: 'hex', label: 'Hex', title: 'Hex: +1d6 necrotic on every hit from an attack roll' },
    { value: 'hunters_mark', label: "Hunter's Mark", title: "Hunter's Mark: +1d6 on every weapon hit" },
];

const MARK_HINTS: Record<Mark, string | null> = {
    none: null,
    hex: 'Cast on an earlier turn: every hit from an attack roll, weapon or spell (each beam or ray), adds 1d6 necrotic. Saves don\'t.',
    hunters_mark:
        "Cast on an earlier turn: every weapon hit, melee or ranged, adds 1d6 of the weapon's damage type. Spells don't.",
};

type TurnPanelProps = {
    build: Build;
    scenario: Scenario;
    issues: BuildIssue[];
    update: BuildUpdater;
};

export function TurnPanel({ build, scenario, issues, update }: TurnPanelProps) {
    const { attacks } = build.turn;
    const resources = turnResources(build);
    const canMain = canAddAttack(build, 'main');
    const canOff = canAddAttack(build, 'off');
    const canSpell = canAddSpell(build);
    const offHint =
        offHandWeapon(build) === null
            ? 'Equip an off-hand weapon to make off-hand attacks.'
            : canOff
              ? null
              : 'No bonus actions left.';

    return (
        <Panel
            title="Your turn"
            subtitle="Attacks and spells happen in this order"
            actions={
                <button
                    type="button"
                    className="button-secondary"
                    disabled={!canMain && !canOff}
                    onClick={() => update(fillTurn)}
                >
                    Fill turn
                </button>
            }
        >
            <ResourceMeter resources={resources} attacksPerAction={build.character.attacksPerAction} />
            <div className="toggle-list toggle-list-inline">
                <ToggleField
                    id="action-surge"
                    label="Action Surge"
                    description="One more action this turn."
                    checked={build.turn.actionSurge}
                    onChange={(actionSurge) => update((b) => updateTurn(b, { actionSurge }))}
                />
                <ToggleField
                    id="blessed"
                    label="Blessed"
                    description="+1d4 to attack rolls."
                    checked={build.turn.blessed}
                    onChange={(blessed) => update((b) => updateTurn(b, { blessed }))}
                />
            </div>

            <SegmentedControl
                name="mark"
                label="Mark on the target (concentration)"
                value={build.turn.mark}
                options={MARK_OPTIONS}
                onChange={(mark) => update((b) => updateTurn(b, { mark }))}
            />
            {MARK_HINTS[build.turn.mark] ? <p className="hint">{MARK_HINTS[build.turn.mark]}</p> : null}

            {attacks.length > 1 ? (
                <div className="set-all" role="group" aria-label="Roll every attack with">
                    <span className="hint">Roll every attack with:</span>
                    {ROLL_MODE_OPTIONS.map((option) => (
                        <button
                            key={option.value}
                            type="button"
                            className="chip-button"
                            onClick={() => update((b) => setAllRollModes(b, option.value))}
                        >
                            {option.label}
                        </button>
                    ))}
                </div>
            ) : null}

            {firstSneakAttackId(build, scenario) !== null ? (
                <p className="hint">Sneak Attack: once per turn, on the first eligible attack that hits.</p>
            ) : null}

            {attacks.length === 0 ? (
                <p className="empty-state">No attacks yet. Add one below, or press Fill turn.</p>
            ) : (
                <ol className="attack-list" aria-label="Planned attacks">
                    {attacks.map((attack, index) => (
                        <AttackCard
                            key={attack.id}
                            build={build}
                            scenario={scenario}
                            attack={attack}
                            index={index}
                            issues={issues.filter((issue) => issue.attackId === attack.id)}
                            update={update}
                        />
                    ))}
                </ol>
            )}

            <div className="add-attack-row">
                <button
                    type="button"
                    className="add-attack add-action"
                    disabled={!canMain}
                    onClick={() => update((b) => addAttack(b, 'main'))}
                >
                    + Main-hand attack <small>Action</small>
                </button>
                <button
                    type="button"
                    className="add-attack add-bonus"
                    disabled={!canOff}
                    onClick={() => update((b) => addAttack(b, 'off'))}
                >
                    + Off-hand attack <small>Bonus action</small>
                </button>
                <button
                    type="button"
                    className="add-attack add-action"
                    disabled={!canSpell}
                    onClick={() => update(addSpell)}
                >
                    + Spell <small>Action</small>
                </button>
            </div>
            {!canMain ? (
                <p className="hint">All actions are planned.</p>
            ) : !canSpell ? (
                <p className="hint">
                    A spell needs a whole action. What's left is {resources.extraAttacksLeft} Extra
                    Attack{resources.extraAttacksLeft > 1 ? 's' : ''} in the Attack action you started.
                </p>
            ) : null}
            {offHint ? <p className="hint">{offHint}</p> : null}
        </Panel>
    );
}
