import { describe, expect, test } from 'vitest';

import { abilityModifier, formatModifier, proficiencyBonus, sneakAttackLevels } from './rules';

describe('abilityModifier', () => {
    test.each([
        [8, -1],
        [9, -1],
        [10, 0],
        [11, 0],
        [12, 1],
        [18, 4],
        [20, 5],
        [30, 10],
    ])('score %i gives %i', (score, modifier) => {
        expect(abilityModifier(score)).toBe(modifier);
    });
});

describe('proficiencyBonus', () => {
    test('follows total character level: +2 at 1-4, +3 at 5-8, +4 at 9-12', () => {
        const bonuses = Array.from({ length: 12 }, (_, i) => proficiencyBonus(i + 1));
        expect(bonuses).toEqual([2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4]);
    });

    test.each([0, 13, 4.5])('rejects level %s', (level) => {
        expect(() => proficiencyBonus(level)).toThrow(RangeError);
    });
});

test('formatModifier signs values with a real minus sign', () => {
    expect(formatModifier(4)).toBe('+4');
    expect(formatModifier(0)).toBe('+0');
    expect(formatModifier(-1)).toBe('−1');
});

test('sneakAttackLevels names the rogue levels for each die count', () => {
    expect(sneakAttackLevels(1)).toBe('Rogue 1–2');
    expect(sneakAttackLevels(6)).toBe('Rogue 11–12');
});
