import { describe, expect, test } from 'vitest';

import { CANTRIPS, CANTRIP_IDS, cantripById, cantripRolls, cantripTier } from './spells';

describe('cantrip catalog', () => {
    test('pins the BG3 numbers (bg3.wiki, accessed 2026-11-09)', () => {
        expect(
            CANTRIPS.map((c) => [c.name, `1${c.die}`, c.damageType, c.delivery, c.range, c.scaling]),
        ).toEqual([
            ['Fire Bolt', '1d10', 'fire', 'ranged', '18 m', 'dice'],
            ['Ray of Frost', '1d8', 'cold', 'ranged', '18 m', 'dice'],
            ['Bone Chill', '1d8', 'necrotic', 'ranged', '18 m', 'dice'],
            ['Shocking Grasp', '1d8', 'lightning', 'melee', '1.5 m', 'dice'],
            ['Thorn Whip', '1d6', 'piercing', 'melee', '9 m', 'dice'],
            ['Eldritch Blast', '1d10', 'force', 'ranged', '18 m', 'beams'],
        ]);
        expect(new Set(CANTRIP_IDS).size).toBe(CANTRIPS.length);
    });

    test('looks cantrips up by id, and rejects unknown ones', () => {
        expect(cantripById('eldritch_blast').name).toBe('Eldritch Blast');
        expect(() => cantripById('produce_flame')).toThrow('Unknown cantrip: produce_flame');
    });
});

describe('cantrip scaling', () => {
    test.each([
        [1, 1],
        [4, 1],
        [5, 2],
        [9, 2],
        [10, 3],
        [12, 3],
    ])('character level %i is tier %i', (level, tier) => {
        expect(cantripTier(level)).toBe(tier);
    });

    test('most cantrips gain a die; Eldritch Blast gains a beam', () => {
        const fireBolt = cantripById('fire_bolt');
        const blast = cantripById('eldritch_blast');

        expect([4, 5, 10].map((level) => cantripRolls(fireBolt, level))).toEqual([
            { dice: '1d10', attackRolls: 1 },
            { dice: '2d10', attackRolls: 1 },
            { dice: '3d10', attackRolls: 1 },
        ]);
        expect([4, 5, 10].map((level) => cantripRolls(blast, level))).toEqual([
            { dice: '1d10', attackRolls: 1 },
            { dice: '1d10', attackRolls: 2 },
            { dice: '1d10', attackRolls: 3 },
        ]);
    });
});
