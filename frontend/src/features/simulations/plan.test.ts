import { describe, expect, test } from 'vitest';

import {
    bonusComponentLabel,
    createDefaultStep,
    damageComponentLabel,
    normalizeStepsForPayload,
    planBudgetUsage,
    removeAt,
    replaceAt,
    validatePlan,
} from './plan';
import type { TurnStepRequest } from '../../api/types';

const BUDGET = { actions: 1, bonus_actions: 1 };

function bonusActionStep(index: number): TurnStepRequest {
    const step = createDefaultStep(index);
    return { ...step, cost: { kind: 'bonus_action', amount: 1 } };
}

function withDamage(
    step: TurnStepRequest,
    flatBonus: number,
    poolLabel: string | null,
): TurnStepRequest {
    const [component] = step.attack.damage.components;
    return {
        ...step,
        attack: {
            ...step.attack,
            damage: { components: [{ ...component, flat_bonus: flatBonus, pool_label: poolLabel }] },
        },
    };
}

function withBonus(step: TurnStepRequest, flat: number, poolLabel: string | null): TurnStepRequest {
    const [component] = step.attack.attack_bonus.components;
    return {
        ...step,
        attack: {
            ...step.attack,
            attack_bonus: { components: [{ ...component, flat, pool_label: poolLabel }] },
        },
    };
}

describe('validatePlan', () => {
    test('accepts the default plan', () => {
        expect(validatePlan([createDefaultStep(1)], BUDGET)).toBeNull();
        expect(validatePlan([createDefaultStep(1), bonusActionStep(2)], BUDGET)).toBeNull();
    });

    test('requires at least one step', () => {
        expect(validatePlan([], BUDGET)).toBe('TurnPlan needs at least one TurnStep.');
    });

    test('rejects plans that spend more than the budget', () => {
        expect(validatePlan([createDefaultStep(1), createDefaultStep(2)], BUDGET)).toBe(
            'Plan spends 2 action(s), but budget allows 1.',
        );
        expect(
            validatePlan([bonusActionStep(1), bonusActionStep(2)], BUDGET),
        ).toBe('Plan spends 2 bonus action(s), but budget allows 1.');
        expect(
            validatePlan([bonusActionStep(1), bonusActionStep(2)], { actions: 1, bonus_actions: 2 }),
        ).toBeNull();
    });

    test('requires names', () => {
        const step = createDefaultStep(1);
        expect(validatePlan([{ ...step, name: '  ' }], BUDGET)).toBe('Each TurnStep needs a name.');
        expect(validatePlan([{ ...step, attack: { ...step.attack, name: '' } }], BUDGET)).toBe(
            'Attack name is required for step "Step 1".',
        );
    });

    test('attack bonus components need a non-zero flat or dice', () => {
        const step = createDefaultStep(1);
        expect(validatePlan([withBonus(step, 0, ' ')], BUDGET)).toBe(
            'Attack bonus component in step "Step 1" needs a non-zero flat or dice pool.',
        );
        expect(validatePlan([withBonus(step, -1, null)], BUDGET)).toBeNull();
        expect(validatePlan([withBonus(step, 0, '1d4')], BUDGET)).toBeNull();
    });

    test('damage components need dice or a positive flat bonus, like the backend', () => {
        const step = createDefaultStep(1);
        const message = 'Damage component in step "Step 1" needs a dice pool or a positive flat bonus.';
        expect(validatePlan([withDamage(step, 0, null)], BUDGET)).toBe(message);
        expect(validatePlan([withDamage(step, -2, '')], BUDGET)).toBe(message);
        expect(validatePlan([withDamage(step, 3, null)], BUDGET)).toBeNull();
        expect(validatePlan([withDamage(step, -1, '1d6')], BUDGET)).toBeNull();
    });

    test('requires source names', () => {
        const step = createDefaultStep(1);
        const [bonus] = step.attack.attack_bonus.components;
        const [damage] = step.attack.damage.components;
        const blankBonusSource = {
            ...step,
            attack: {
                ...step.attack,
                attack_bonus: { components: [{ ...bonus, source: { ...bonus.source, name: '' } }] },
            },
        };
        const blankDamageSource = {
            ...step,
            attack: {
                ...step.attack,
                damage: { components: [{ ...damage, source: { ...damage.source, name: ' ' } }] },
            },
        };

        expect(validatePlan([blankBonusSource], BUDGET)).toBe(
            'Attack bonus source name cannot be empty in step "Step 1".',
        );
        expect(validatePlan([blankDamageSource], BUDGET)).toBe(
            'Damage source name cannot be empty in step "Step 1".',
        );
    });
});

describe('planBudgetUsage', () => {
    test('sums action and bonus action amounts', () => {
        const twoActions = { ...createDefaultStep(1), cost: { kind: 'action' as const, amount: 2 } };
        expect(planBudgetUsage([twoActions, bonusActionStep(2)])).toEqual({
            actions: 2,
            bonusActions: 1,
        });
    });
});

describe('normalizeStepsForPayload', () => {
    test('trims names and turns blank dice labels into null', () => {
        const step = withDamage(withBonus(createDefaultStep(1), 5, '  '), 3, ' 2d6 ');
        const padded = {
            ...step,
            name: '  Main hand ',
            attack: { ...step.attack, name: ' Dagger ' },
        };

        const [normalized] = normalizeStepsForPayload([padded]);

        expect(normalized.name).toBe('Main hand');
        expect(normalized.attack.name).toBe('Dagger');
        expect(normalized.attack.attack_bonus.components[0].pool_label).toBeNull();
        expect(normalized.attack.damage.components[0].pool_label).toBe('2d6');
        expect(padded.name).toBe('  Main hand ');
    });
});

describe('labels', () => {
    test('describe bonus and damage components', () => {
        const step = createDefaultStep(1);
        const [bonus] = step.attack.attack_bonus.components;
        const [damage] = step.attack.damage.components;

        expect(bonusComponentLabel({ ...bonus, flat: 4, pool_label: '1d4' })).toBe('+4 + 1d4');
        expect(bonusComponentLabel({ ...bonus, flat: -1, pool_label: null })).toBe('-1');
        expect(bonusComponentLabel({ ...bonus, flat: 0, pool_label: null })).toBe('invalid');
        expect(damageComponentLabel({ ...damage, flat_bonus: 4, pool_label: '1d8' })).toBe(
            '1d8 +4 piercing',
        );
        expect(damageComponentLabel({ ...damage, flat_bonus: 0, pool_label: '2d6' })).toBe(
            '2d6 piercing',
        );
    });
});

describe('list helpers', () => {
    test('replaceAt and removeAt return new arrays', () => {
        const items = [1, 2, 3];

        expect(replaceAt(items, 1, (n) => n * 10)).toEqual([1, 20, 3]);
        expect(removeAt(items, 0)).toEqual([2, 3]);
        expect(items).toEqual([1, 2, 3]);
    });
});
