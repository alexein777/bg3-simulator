import {
    ACTION_TYPES,
    ROLL_MODES,
    createDefaultAttackBonusComponent,
    createDefaultDamageComponent,
    removeAt,
    replaceAt,
} from '../plan';
import type {
    ActionType,
    AttackBonusComponentRequest,
    AttackProfileRequest,
    DamageComponentRequest,
    RollMode,
    TurnStepRequest,
} from '../../../api/types';
import { AttackBonusComponentRow } from './AttackBonusComponentRow';
import { DamageComponentRow } from './DamageComponentRow';

type TurnStepEditorProps = {
    step: TurnStepRequest;
    stepIndex: number;
    canRemove: boolean;
    onChange: (step: TurnStepRequest) => void;
    onRemove: () => void;
};

export function TurnStepEditor({
    step,
    stepIndex,
    canRemove,
    onChange,
    onRemove,
}: TurnStepEditorProps) {
    const { attack } = step;

    function updateAttack(changes: Partial<AttackProfileRequest>): void {
        onChange({ ...step, attack: { ...attack, ...changes } });
    }

    function setBonusComponents(components: AttackBonusComponentRequest[]): void {
        updateAttack({ attack_bonus: { components } });
    }

    function setDamageComponents(components: DamageComponentRequest[]): void {
        updateAttack({ damage: { components } });
    }

    const bonusComponents = attack.attack_bonus.components;
    const damageComponents = attack.damage.components;

    return (
        <article className="nested-card">
            <div className="nested-card-header">
                <strong>Step {stepIndex + 1}</strong>
                {canRemove ? (
                    <button type="button" className="button-danger" onClick={onRemove}>
                        Remove
                    </button>
                ) : null}
            </div>

            <div className="inline-grid-2">
                <label htmlFor={`step-name-${stepIndex}`}>
                    Step name
                    <input
                        id={`step-name-${stepIndex}`}
                        type="text"
                        value={step.name}
                        onChange={(event) => onChange({ ...step, name: event.target.value })}
                    />
                </label>

                <label htmlFor={`attack-name-${stepIndex}`}>
                    Attack profile name
                    <input
                        id={`attack-name-${stepIndex}`}
                        type="text"
                        value={attack.name}
                        onChange={(event) => updateAttack({ name: event.target.value })}
                    />
                </label>

                <label htmlFor={`cost-kind-${stepIndex}`}>
                    Action type
                    <select
                        id={`cost-kind-${stepIndex}`}
                        value={step.cost.kind}
                        onChange={(event) =>
                            onChange({
                                ...step,
                                cost: { ...step.cost, kind: event.target.value as ActionType },
                            })
                        }
                    >
                        {ACTION_TYPES.map((type) => (
                            <option key={type} value={type}>
                                {type}
                            </option>
                        ))}
                    </select>
                </label>

                <label htmlFor={`cost-amount-${stepIndex}`}>
                    Action amount
                    <input
                        id={`cost-amount-${stepIndex}`}
                        type="number"
                        min={1}
                        value={step.cost.amount}
                        onChange={(event) =>
                            onChange({
                                ...step,
                                cost: { ...step.cost, amount: Number(event.target.value) },
                            })
                        }
                    />
                </label>

                <label htmlFor={`roll-mode-${stepIndex}`}>
                    Roll mode
                    <select
                        id={`roll-mode-${stepIndex}`}
                        value={attack.spec.mode}
                        onChange={(event) =>
                            updateAttack({
                                spec: { ...attack.spec, mode: event.target.value as RollMode },
                            })
                        }
                    >
                        {ROLL_MODES.map((mode) => (
                            <option key={mode} value={mode}>
                                {mode}
                            </option>
                        ))}
                    </select>
                </label>

                <label htmlFor={`crit-min-${stepIndex}`}>
                    Crit min
                    <input
                        id={`crit-min-${stepIndex}`}
                        type="number"
                        min={1}
                        max={20}
                        value={attack.crit_min}
                        onChange={(event) => updateAttack({ crit_min: Number(event.target.value) })}
                    />
                </label>
            </div>

            <label htmlFor={`halfling-luck-${stepIndex}`} className="checkbox-line">
                <input
                    id={`halfling-luck-${stepIndex}`}
                    type="checkbox"
                    checked={attack.spec.halfling_luck}
                    onChange={(event) =>
                        updateAttack({
                            spec: { ...attack.spec, halfling_luck: event.target.checked },
                        })
                    }
                />
                Halfling luck
            </label>

            <div className="subsection-tight">
                <div className="subsection-header">
                    <h4>Attack Bonus Components</h4>
                    <button
                        type="button"
                        className="button-secondary"
                        onClick={() =>
                            setBonusComponents([
                                ...bonusComponents,
                                createDefaultAttackBonusComponent(0),
                            ])
                        }
                    >
                        + Add bonus component
                    </button>
                </div>

                {bonusComponents.map((component, componentIndex) => (
                    <AttackBonusComponentRow
                        key={`bonus-${stepIndex}-${componentIndex}`}
                        component={component}
                        canRemove={bonusComponents.length > 1}
                        onChange={(updated) =>
                            setBonusComponents(
                                replaceAt(bonusComponents, componentIndex, () => updated),
                            )
                        }
                        onRemove={() => setBonusComponents(removeAt(bonusComponents, componentIndex))}
                    />
                ))}
            </div>

            <div className="subsection-tight">
                <div className="subsection-header">
                    <h4>Damage Components</h4>
                    <button
                        type="button"
                        className="button-secondary"
                        onClick={() =>
                            setDamageComponents([
                                ...damageComponents,
                                createDefaultDamageComponent(0),
                            ])
                        }
                    >
                        + Add damage component
                    </button>
                </div>

                {damageComponents.map((component, componentIndex) => (
                    <DamageComponentRow
                        key={`damage-${stepIndex}-${componentIndex}`}
                        component={component}
                        canRemove={damageComponents.length > 1}
                        onChange={(updated) =>
                            setDamageComponents(
                                replaceAt(damageComponents, componentIndex, () => updated),
                            )
                        }
                        onRemove={() =>
                            setDamageComponents(removeAt(damageComponents, componentIndex))
                        }
                    />
                ))}
            </div>
        </article>
    );
}
