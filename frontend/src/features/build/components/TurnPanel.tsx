import { Panel } from '../../../components/ui/Panel';
import { ToggleField } from '../../../components/ui/ToggleField';
import type { Build, Scenario, TurnResources } from '../model';
import { firstSneakAttackId } from '../compile';
import {
    addAttack,
    canAddAttack,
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
                label="Action attacks"
                shape="action"
                used={resources.usedActionAttacks}
                available={resources.actionAttacks}
                detail={attacksPerAction > 1 ? `${attacksPerAction} per action` : undefined}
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
    const offHint =
        offHandWeapon(build) === null
            ? 'Equip an off-hand weapon to make off-hand attacks.'
            : canOff
              ? null
              : 'No bonus actions left.';

    return (
        <Panel
            title="Your turn"
            subtitle="Attacks happen in this order"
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
            </div>
            {!canMain ? <p className="hint">All action attacks are planned.</p> : null}
            {offHint ? <p className="hint">{offHint}</p> : null}
        </Panel>
    );
}
