import { useState, type FormEvent } from 'react';

import { simulateTurns } from '../../../api/client';
import type {
    ActionType,
    AttackBonusComponentRequest,
    DamageComponentRequest,
    DamageType,
    RollMode,
    SourceKind,
    TurnBudgetSpecRequest,
    TurnSimulationResponse,
    TurnStepRequest,
} from '../types';
import { SimulationResultCard } from './SimulationResultCard';

const SOURCE_KINDS: SourceKind[] = [
    'weapon',
    'spell',
    'item',
    'feat',
    'attribute',
    'proficiency',
    'class_feature',
    'condition',
    'other',
];

const ROLL_MODES: RollMode[] = ['normal', 'advantage', 'disadvantage'];
const ACTION_TYPES: ActionType[] = ['action', 'bonus_action'];

const DAMAGE_TYPES: DamageType[] = [
    'untyped',
    'slashing',
    'piercing',
    'bludgeoning',
    'fire',
    'cold',
    'lightning',
    'thunder',
    'poison',
    'acid',
    'force',
    'necrotic',
    'radiant',
    'psychic',
];

function createDefaultAttackBonusComponent(flat = 8): AttackBonusComponentRequest {
    return {
        source: {
            kind: 'attribute',
            name: flat === 8 ? 'Dex + Proficiency' : 'Modifier',
            description: '',
            tags: [],
        },
        flat,
        pool_label: null,
    };
}

function createDefaultDamageComponent(flatBonus = 4): DamageComponentRequest {
    return {
        source: {
            kind: 'weapon',
            name: 'Weapon',
            description: '',
            tags: [],
        },
        flat_bonus: flatBonus,
        pool_label: '1d8',
        damage_type: 'piercing',
    };
}

function createDefaultStep(index: number): TurnStepRequest {
    return {
        name: `Step ${index}`,
        cost: {
            kind: 'action',
            amount: 1,
        },
        attack: {
            name: `Attack ${index}`,
            crit_min: 20,
            spec: {
                mode: 'normal',
                halfling_luck: false,
            },
            attack_bonus: {
                components: [createDefaultAttackBonusComponent(index === 1 ? 8 : 4)],
            },
            damage: {
                components: [createDefaultDamageComponent(index === 1 ? 4 : 1)],
            },
        },
    };
}

function hasFlatOrPool(flat: number, poolLabel: string | null): boolean {
    return flat !== 0 || (poolLabel !== null && poolLabel.trim().length > 0);
}

function bonusComponentLabel(component: AttackBonusComponentRequest): string {
    const tokens: string[] = [];
    if (component.flat !== 0) {
        tokens.push(component.flat > 0 ? `+${component.flat}` : `${component.flat}`);
    }
    if (component.pool_label && component.pool_label.trim().length > 0) {
        tokens.push(component.pool_label.trim());
    }
    return tokens.join(' + ') || 'invalid';
}

function damageComponentLabel(component: DamageComponentRequest): string {
    const tokens: string[] = [];
    if (component.pool_label && component.pool_label.trim().length > 0) {
        tokens.push(component.pool_label.trim());
    }
    if (component.flat_bonus !== 0) {
        tokens.push(component.flat_bonus > 0 ? `+${component.flat_bonus}` : `${component.flat_bonus}`);
    }
    tokens.push(component.damage_type);
    return tokens.join(' ');
}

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

    function updateStep(stepIndex: number, updater: (step: TurnStepRequest) => TurnStepRequest): void {
        setSteps((current) => current.map((step, index) => (index === stepIndex ? updater(step) : step)));
    }

    function addStep(): void {
        setSteps((current) => [...current, createDefaultStep(current.length + 1)]);
    }

    function removeStep(stepIndex: number): void {
        setSteps((current) => current.filter((_, index) => index !== stepIndex));
    }

    function addAttackBonusComponent(stepIndex: number): void {
        updateStep(stepIndex, (step) => ({
            ...step,
            attack: {
                ...step.attack,
                attack_bonus: {
                    components: [
                        ...step.attack.attack_bonus.components,
                        createDefaultAttackBonusComponent(0),
                    ],
                },
            },
        }));
    }

    function removeAttackBonusComponent(stepIndex: number, componentIndex: number): void {
        updateStep(stepIndex, (step) => ({
            ...step,
            attack: {
                ...step.attack,
                attack_bonus: {
                    components: step.attack.attack_bonus.components.filter(
                        (_, index) => index !== componentIndex,
                    ),
                },
            },
        }));
    }

    function addDamageComponent(stepIndex: number): void {
        updateStep(stepIndex, (step) => ({
            ...step,
            attack: {
                ...step.attack,
                damage: {
                    components: [...step.attack.damage.components, createDefaultDamageComponent(0)],
                },
            },
        }));
    }

    function removeDamageComponent(stepIndex: number, componentIndex: number): void {
        updateStep(stepIndex, (step) => ({
            ...step,
            attack: {
                ...step.attack,
                damage: {
                    components: step.attack.damage.components.filter((_, index) => index !== componentIndex),
                },
            },
        }));
    }

    function normalizeStepsForPayload(input: TurnStepRequest[]): TurnStepRequest[] {
        return input.map((step) => ({
            ...step,
            name: step.name.trim(),
            attack: {
                ...step.attack,
                name: step.attack.name.trim(),
                attack_bonus: {
                    components: step.attack.attack_bonus.components.map((component) => ({
                        ...component,
                        source: {
                            ...component.source,
                            name: component.source.name.trim(),
                        },
                        pool_label:
                            component.pool_label && component.pool_label.trim().length > 0
                                ? component.pool_label.trim()
                                : null,
                    })),
                },
                damage: {
                    components: step.attack.damage.components.map((component) => ({
                        ...component,
                        source: {
                            ...component.source,
                            name: component.source.name.trim(),
                        },
                        pool_label:
                            component.pool_label && component.pool_label.trim().length > 0
                                ? component.pool_label.trim()
                                : null,
                    })),
                },
            },
        }));
    }

    const spentActions = steps
        .filter((step) => step.cost.kind === 'action')
        .reduce((sum, step) => sum + step.cost.amount, 0);
    const spentBonusActions = steps
        .filter((step) => step.cost.kind === 'bonus_action')
        .reduce((sum, step) => sum + step.cost.amount, 0);

    const structuralValidationError = (() => {
        if (steps.length === 0) {
            return 'TurnPlan needs at least one TurnStep.';
        }

        if (spentActions > budgetSpec.actions) {
            return `Plan spends ${spentActions} action(s), but budget allows ${budgetSpec.actions}.`;
        }

        if (spentBonusActions > budgetSpec.bonus_actions) {
            return `Plan spends ${spentBonusActions} bonus action(s), but budget allows ${budgetSpec.bonus_actions}.`;
        }

        for (const step of steps) {
            if (step.name.trim().length === 0) {
                return 'Each TurnStep needs a name.';
            }

            if (step.attack.name.trim().length === 0) {
                return `Attack name is required for step "${step.name}".`;
            }

            if (step.attack.attack_bonus.components.length === 0) {
                return `At least one attack bonus component is required for step "${step.name}".`;
            }

            if (step.attack.damage.components.length === 0) {
                return `At least one damage component is required for step "${step.name}".`;
            }

            for (const component of step.attack.attack_bonus.components) {
                if (component.source.name.trim().length === 0) {
                    return `Attack bonus source name cannot be empty in step "${step.name}".`;
                }
                if (!hasFlatOrPool(component.flat, component.pool_label)) {
                    return `Attack bonus component in step "${step.name}" needs a non-zero flat or dice pool.`;
                }
            }

            for (const component of step.attack.damage.components) {
                if (component.source.name.trim().length === 0) {
                    return `Damage source name cannot be empty in step "${step.name}".`;
                }
                if (!hasFlatOrPool(component.flat_bonus, component.pool_label)) {
                    return `Damage component in step "${step.name}" needs a non-zero flat bonus or dice pool.`;
                }
            }
        }

        return null;
    })();

    const canSubmit = !isSubmitting && structuralValidationError === null;

    async function onSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
        event.preventDefault();
        setError(null);

        if (structuralValidationError) {
            setError(structuralValidationError);
            return;
        }

        setIsSubmitting(true);

        try {
            const payloadSeed = seed.trim() === '' ? null : Number(seed);
            const payloadSteps = normalizeStepsForPayload(steps);

            if (payloadSeed !== null && Number.isNaN(payloadSeed)) {
                throw new Error('Seed must be an integer or empty.');
            }

            const response = await simulateTurns({
                iterations,
                target_ac: targetAc,
                seed: payloadSeed,
                budget_spec: budgetSpec,
                plan: {
                    steps: payloadSteps,
                },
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
                <section className="subsection">
                    <h3>Turn Budget</h3>
                    <div className="inline-grid-2">
                        <label htmlFor="budget-actions">
                            Actions
                            <input
                                id="budget-actions"
                                type="number"
                                value={budgetSpec.actions}
                                min={0}
                                onChange={(event) =>
                                    setBudgetSpec((current) => ({
                                        ...current,
                                        actions: Number(event.target.value),
                                    }))
                                }
                            />
                        </label>

                        <label htmlFor="budget-bonus-actions">
                            Bonus actions
                            <input
                                id="budget-bonus-actions"
                                type="number"
                                value={budgetSpec.bonus_actions}
                                min={0}
                                onChange={(event) =>
                                    setBudgetSpec((current) => ({
                                        ...current,
                                        bonus_actions: Number(event.target.value),
                                    }))
                                }
                            />
                        </label>
                    </div>
                </section>

                <section className="subsection">
                    <div className="subsection-header">
                        <h3>Turn Steps</h3>
                        <button
                            type="button"
                            className="button-secondary"
                            onClick={addStep}
                        >
                            + Add step
                        </button>
                    </div>

                    {steps.map((step, stepIndex) => (
                        <article key={`step-${stepIndex}`} className="nested-card">
                            <div className="nested-card-header">
                                <strong>Step {stepIndex + 1}</strong>
                                {steps.length > 1 ? (
                                    <button
                                        type="button"
                                        className="button-danger"
                                        onClick={() => removeStep(stepIndex)}
                                    >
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
                                        onChange={(event) =>
                                            updateStep(stepIndex, (current) => ({
                                                ...current,
                                                name: event.target.value,
                                            }))
                                        }
                                    />
                                </label>

                                <label htmlFor={`attack-name-${stepIndex}`}>
                                    Attack profile name
                                    <input
                                        id={`attack-name-${stepIndex}`}
                                        type="text"
                                        value={step.attack.name}
                                        onChange={(event) =>
                                            updateStep(stepIndex, (current) => ({
                                                ...current,
                                                attack: {
                                                    ...current.attack,
                                                    name: event.target.value,
                                                },
                                            }))
                                        }
                                    />
                                </label>

                                <label htmlFor={`cost-kind-${stepIndex}`}>
                                    Action type
                                    <select
                                        id={`cost-kind-${stepIndex}`}
                                        value={step.cost.kind}
                                        onChange={(event) =>
                                            updateStep(stepIndex, (current) => ({
                                                ...current,
                                                cost: {
                                                    ...current.cost,
                                                    kind: event.target.value as ActionType,
                                                },
                                            }))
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
                                            updateStep(stepIndex, (current) => ({
                                                ...current,
                                                cost: {
                                                    ...current.cost,
                                                    amount: Number(event.target.value),
                                                },
                                            }))
                                        }
                                    />
                                </label>

                                <label htmlFor={`roll-mode-${stepIndex}`}>
                                    Roll mode
                                    <select
                                        id={`roll-mode-${stepIndex}`}
                                        value={step.attack.spec.mode}
                                        onChange={(event) =>
                                            updateStep(stepIndex, (current) => ({
                                                ...current,
                                                attack: {
                                                    ...current.attack,
                                                    spec: {
                                                        ...current.attack.spec,
                                                        mode: event.target.value as RollMode,
                                                    },
                                                },
                                            }))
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
                                        value={step.attack.crit_min}
                                        onChange={(event) =>
                                            updateStep(stepIndex, (current) => ({
                                                ...current,
                                                attack: {
                                                    ...current.attack,
                                                    crit_min: Number(event.target.value),
                                                },
                                            }))
                                        }
                                    />
                                </label>
                            </div>

                            <label htmlFor={`halfling-luck-${stepIndex}`} className="checkbox-line">
                                <input
                                    id={`halfling-luck-${stepIndex}`}
                                    type="checkbox"
                                    checked={step.attack.spec.halfling_luck}
                                    onChange={(event) =>
                                        updateStep(stepIndex, (current) => ({
                                            ...current,
                                            attack: {
                                                ...current.attack,
                                                spec: {
                                                    ...current.attack.spec,
                                                    halfling_luck: event.target.checked,
                                                },
                                            },
                                        }))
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
                                        onClick={() => addAttackBonusComponent(stepIndex)}
                                    >
                                        + Add bonus component
                                    </button>
                                </div>

                                {step.attack.attack_bonus.components.map((component, componentIndex) => (
                                    <div
                                        className="nested-row"
                                        key={`bonus-${stepIndex}-${componentIndex}`}
                                    >
                                        <label>
                                            Source kind
                                            <select
                                                value={component.source.kind}
                                                onChange={(event) =>
                                                    updateStep(stepIndex, (current) => ({
                                                        ...current,
                                                        attack: {
                                                            ...current.attack,
                                                            attack_bonus: {
                                                                components:
                                                                    current.attack.attack_bonus.components.map(
                                                                        (item, index) =>
                                                                            index === componentIndex
                                                                                ? {
                                                                                    ...item,
                                                                                    source: {
                                                                                        ...item.source,
                                                                                        kind: event.target
                                                                                            .value as SourceKind,
                                                                                    },
                                                                                }
                                                                                : item,
                                                                    ),
                                                            },
                                                        },
                                                    }))
                                                }
                                            >
                                                {SOURCE_KINDS.map((kind) => (
                                                    <option key={kind} value={kind}>
                                                        {kind}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>

                                        <label>
                                            Source name
                                            <input
                                                type="text"
                                                value={component.source.name}
                                                onChange={(event) =>
                                                    updateStep(stepIndex, (current) => ({
                                                        ...current,
                                                        attack: {
                                                            ...current.attack,
                                                            attack_bonus: {
                                                                components:
                                                                    current.attack.attack_bonus.components.map(
                                                                        (item, index) =>
                                                                            index === componentIndex
                                                                                ? {
                                                                                    ...item,
                                                                                    source: {
                                                                                        ...item.source,
                                                                                        name: event.target.value,
                                                                                    },
                                                                                }
                                                                                : item,
                                                                    ),
                                                            },
                                                        },
                                                    }))
                                                }
                                            />
                                        </label>

                                        <label>
                                            Flat bonus
                                            <input
                                                type="number"
                                                value={component.flat}
                                                onChange={(event) =>
                                                    updateStep(stepIndex, (current) => ({
                                                        ...current,
                                                        attack: {
                                                            ...current.attack,
                                                            attack_bonus: {
                                                                components:
                                                                    current.attack.attack_bonus.components.map(
                                                                        (item, index) =>
                                                                            index === componentIndex
                                                                                ? {
                                                                                    ...item,
                                                                                    flat: Number(
                                                                                        event.target.value,
                                                                                    ),
                                                                                }
                                                                                : item,
                                                                    ),
                                                            },
                                                        },
                                                    }))
                                                }
                                            />
                                        </label>

                                        <label>
                                            Dice pool (optional)
                                            <input
                                                type="text"
                                                placeholder="e.g. 1d4"
                                                value={component.pool_label ?? ''}
                                                onChange={(event) =>
                                                    updateStep(stepIndex, (current) => ({
                                                        ...current,
                                                        attack: {
                                                            ...current.attack,
                                                            attack_bonus: {
                                                                components:
                                                                    current.attack.attack_bonus.components.map(
                                                                        (item, index) =>
                                                                            index === componentIndex
                                                                                ? {
                                                                                    ...item,
                                                                                    pool_label: event.target.value,
                                                                                }
                                                                                : item,
                                                                    ),
                                                            },
                                                        },
                                                    }))
                                                }
                                            />
                                        </label>

                                        {step.attack.attack_bonus.components.length > 1 ? (
                                            <button
                                                type="button"
                                                className="button-danger"
                                                onClick={() =>
                                                    removeAttackBonusComponent(stepIndex, componentIndex)
                                                }
                                            >
                                                Remove
                                            </button>
                                        ) : null}
                                    </div>
                                ))}
                            </div>

                            <div className="subsection-tight">
                                <div className="subsection-header">
                                    <h4>Damage Components</h4>
                                    <button
                                        type="button"
                                        className="button-secondary"
                                        onClick={() => addDamageComponent(stepIndex)}
                                    >
                                        + Add damage component
                                    </button>
                                </div>

                                {step.attack.damage.components.map((component, componentIndex) => (
                                    <div
                                        className="nested-row"
                                        key={`damage-${stepIndex}-${componentIndex}`}
                                    >
                                        <label>
                                            Source kind
                                            <select
                                                value={component.source.kind}
                                                onChange={(event) =>
                                                    updateStep(stepIndex, (current) => ({
                                                        ...current,
                                                        attack: {
                                                            ...current.attack,
                                                            damage: {
                                                                components:
                                                                    current.attack.damage.components.map(
                                                                        (item, index) =>
                                                                            index === componentIndex
                                                                                ? {
                                                                                    ...item,
                                                                                    source: {
                                                                                        ...item.source,
                                                                                        kind: event.target
                                                                                            .value as SourceKind,
                                                                                    },
                                                                                }
                                                                                : item,
                                                                    ),
                                                            },
                                                        },
                                                    }))
                                                }
                                            >
                                                {SOURCE_KINDS.map((kind) => (
                                                    <option key={kind} value={kind}>
                                                        {kind}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>

                                        <label>
                                            Source name
                                            <input
                                                type="text"
                                                value={component.source.name}
                                                onChange={(event) =>
                                                    updateStep(stepIndex, (current) => ({
                                                        ...current,
                                                        attack: {
                                                            ...current.attack,
                                                            damage: {
                                                                components:
                                                                    current.attack.damage.components.map(
                                                                        (item, index) =>
                                                                            index === componentIndex
                                                                                ? {
                                                                                    ...item,
                                                                                    source: {
                                                                                        ...item.source,
                                                                                        name: event.target.value,
                                                                                    },
                                                                                }
                                                                                : item,
                                                                    ),
                                                            },
                                                        },
                                                    }))
                                                }
                                            />
                                        </label>

                                        <label>
                                            Flat bonus
                                            <input
                                                type="number"
                                                value={component.flat_bonus}
                                                onChange={(event) =>
                                                    updateStep(stepIndex, (current) => ({
                                                        ...current,
                                                        attack: {
                                                            ...current.attack,
                                                            damage: {
                                                                components:
                                                                    current.attack.damage.components.map(
                                                                        (item, index) =>
                                                                            index === componentIndex
                                                                                ? {
                                                                                    ...item,
                                                                                    flat_bonus: Number(
                                                                                        event.target.value,
                                                                                    ),
                                                                                }
                                                                                : item,
                                                                    ),
                                                            },
                                                        },
                                                    }))
                                                }
                                            />
                                        </label>

                                        <label>
                                            Dice pool (optional)
                                            <input
                                                type="text"
                                                placeholder="e.g. 1d6"
                                                value={component.pool_label ?? ''}
                                                onChange={(event) =>
                                                    updateStep(stepIndex, (current) => ({
                                                        ...current,
                                                        attack: {
                                                            ...current.attack,
                                                            damage: {
                                                                components:
                                                                    current.attack.damage.components.map(
                                                                        (item, index) =>
                                                                            index === componentIndex
                                                                                ? {
                                                                                    ...item,
                                                                                    pool_label: event.target.value,
                                                                                }
                                                                                : item,
                                                                    ),
                                                            },
                                                        },
                                                    }))
                                                }
                                            />
                                        </label>

                                        <label>
                                            Damage type
                                            <select
                                                value={component.damage_type}
                                                onChange={(event) =>
                                                    updateStep(stepIndex, (current) => ({
                                                        ...current,
                                                        attack: {
                                                            ...current.attack,
                                                            damage: {
                                                                components:
                                                                    current.attack.damage.components.map(
                                                                        (item, index) =>
                                                                            index === componentIndex
                                                                                ? {
                                                                                    ...item,
                                                                                    damage_type: event.target
                                                                                        .value as DamageType,
                                                                                }
                                                                                : item,
                                                                    ),
                                                            },
                                                        },
                                                    }))
                                                }
                                            >
                                                {DAMAGE_TYPES.map((type) => (
                                                    <option key={type} value={type}>
                                                        {type}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>

                                        {step.attack.damage.components.length > 1 ? (
                                            <button
                                                type="button"
                                                className="button-danger"
                                                onClick={() =>
                                                    removeDamageComponent(stepIndex, componentIndex)
                                                }
                                            >
                                                Remove
                                            </button>
                                        ) : null}
                                    </div>
                                ))}
                            </div>
                        </article>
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

                <section className="subsection summary-box" aria-live="polite">
                    <h3>Turn Plan Summary</h3>
                    <p>
                        Budget: {budgetSpec.actions} action(s), {budgetSpec.bonus_actions} bonus action(s)
                    </p>
                    <p>
                        Planned usage: {spentActions} action(s), {spentBonusActions} bonus action(s)
                    </p>
                    <ul className="summary-list">
                        {steps.map((step, index) => (
                            <li key={`summary-${index}`}>
                                <strong>{step.name}</strong> [{step.cost.kind} x{step.cost.amount}] -{' '}
                                {step.attack.name} (crit {step.attack.crit_min}, mode {step.attack.spec.mode}
                                {step.attack.spec.halfling_luck ? ', halfling luck' : ''})
                                <div>
                                    To-hit: {step.attack.attack_bonus.components.map(bonusComponentLabel).join(' + ')}
                                </div>
                                <div>
                                    Damage: {step.attack.damage.components.map(damageComponentLabel).join(' + ')}
                                </div>
                            </li>
                        ))}
                    </ul>
                    {structuralValidationError ? (
                        <p className="error">{structuralValidationError}</p>
                    ) : null}
                </section>

                <button type="submit" disabled={!canSubmit}>
                    {isSubmitting ? 'Running...' : 'Run simulation'}
                </button>
            </form>

            {error ? <p className="error">{error}</p> : null}
            {result ? <SimulationResultCard result={result} /> : null}
        </section>
    );
}
