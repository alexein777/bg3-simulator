// Pure turn-plan logic for the simulation form: option lists, defaults,
// labels, budget usage, validation, and payload normalization. No React here.
import type {
    ActionType,
    AttackBonusComponentRequest,
    DamageComponentRequest,
    DamageType,
    RollMode,
    SourceKind,
    TurnBudgetSpecRequest,
    TurnStepRequest,
} from '../../api/types';

export const SOURCE_KINDS: SourceKind[] = [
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

export const ROLL_MODES: RollMode[] = ['normal', 'advantage', 'disadvantage'];

export const ACTION_TYPES: ActionType[] = ['action', 'bonus_action'];

export const DAMAGE_TYPES: DamageType[] = [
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

export function createDefaultAttackBonusComponent(flat = 8): AttackBonusComponentRequest {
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

export function createDefaultDamageComponent(flatBonus = 4): DamageComponentRequest {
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
        dice_modifiers: [],
    };
}

export function createDefaultStep(index: number): TurnStepRequest {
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
            once_per_turn_damage: [],
        },
    };
}

// --- Immutable list helpers ---------------------------------------------

export function replaceAt<T>(items: T[], index: number, updater: (item: T) => T): T[] {
    return items.map((item, i) => (i === index ? updater(item) : item));
}

export function removeAt<T>(items: T[], index: number): T[] {
    return items.filter((_, i) => i !== index);
}

// --- Labels -----------------------------------------------------------------

function hasPoolLabel(poolLabel: string | null): boolean {
    return poolLabel !== null && poolLabel.trim().length > 0;
}

function signed(value: number): string {
    return value > 0 ? `+${value}` : `${value}`;
}

export function bonusComponentLabel(component: AttackBonusComponentRequest): string {
    const tokens: string[] = [];
    if (component.flat !== 0) {
        tokens.push(signed(component.flat));
    }
    if (hasPoolLabel(component.pool_label)) {
        tokens.push(component.pool_label!.trim());
    }
    return tokens.join(' + ') || 'invalid';
}

export function damageComponentLabel(component: DamageComponentRequest): string {
    const tokens: string[] = [];
    if (hasPoolLabel(component.pool_label)) {
        tokens.push(component.pool_label!.trim());
    }
    if (component.flat_bonus !== 0) {
        tokens.push(signed(component.flat_bonus));
    }
    tokens.push(component.damage_type);
    return tokens.join(' ');
}

// --- Budget and validation --------------------------------------------------

export type BudgetUsage = {
    actions: number;
    bonusActions: number;
};

export function planBudgetUsage(steps: TurnStepRequest[]): BudgetUsage {
    const spent = (kind: ActionType) =>
        steps
            .filter((step) => step.cost.kind === kind)
            .reduce((sum, step) => sum + step.cost.amount, 0);

    return { actions: spent('action'), bonusActions: spent('bonus_action') };
}

/**
 * First structural problem with the plan, or null when it can be submitted.
 * Mirrors the backend's domain rules so most mistakes are caught before a
 * request; the backend stays authoritative (e.g. for dice label syntax).
 */
export function validatePlan(
    steps: TurnStepRequest[],
    budget: TurnBudgetSpecRequest,
): string | null {
    if (steps.length === 0) {
        return 'TurnPlan needs at least one TurnStep.';
    }

    const usage = planBudgetUsage(steps);
    if (usage.actions > budget.actions) {
        return `Plan spends ${usage.actions} action(s), but budget allows ${budget.actions}.`;
    }
    if (usage.bonusActions > budget.bonus_actions) {
        return `Plan spends ${usage.bonusActions} bonus action(s), but budget allows ${budget.bonus_actions}.`;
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
            if (component.flat === 0 && !hasPoolLabel(component.pool_label)) {
                return `Attack bonus component in step "${step.name}" needs a non-zero flat or dice pool.`;
            }
        }

        for (const component of step.attack.damage.components) {
            if (component.source.name.trim().length === 0) {
                return `Damage source name cannot be empty in step "${step.name}".`;
            }
            if (component.flat_bonus <= 0 && !hasPoolLabel(component.pool_label)) {
                return `Damage component in step "${step.name}" needs a dice pool or a positive flat bonus.`;
            }
        }
    }

    return null;
}

// --- Payload ----------------------------------------------------------------

function normalizePoolLabel(poolLabel: string | null): string | null {
    return hasPoolLabel(poolLabel) ? poolLabel!.trim() : null;
}

/** Trim names and turn blank dice labels into null, as the API expects. */
export function normalizeStepsForPayload(steps: TurnStepRequest[]): TurnStepRequest[] {
    return steps.map((step) => ({
        ...step,
        name: step.name.trim(),
        attack: {
            ...step.attack,
            name: step.attack.name.trim(),
            attack_bonus: {
                components: step.attack.attack_bonus.components.map((component) => ({
                    ...component,
                    source: { ...component.source, name: component.source.name.trim() },
                    pool_label: normalizePoolLabel(component.pool_label),
                })),
            },
            damage: {
                components: step.attack.damage.components.map((component) => ({
                    ...component,
                    source: { ...component.source, name: component.source.name.trim() },
                    pool_label: normalizePoolLabel(component.pool_label),
                })),
            },
        },
    }));
}
