import { describe, expect, test } from 'vitest';

import {
    SPELLS,
    SPELL_IDS,
    cantripTier,
    customSpellSave,
    grow,
    spellAttackAt,
    spellById,
    type SpellDefinition,
    type SpellId,
} from './spells';

describe('spell catalog', () => {
    test('pins the BG3 numbers (bg3.wiki, accessed 2026-11-09)', () => {
        expect(
            SPELLS.map((s) => [
                s.name,
                `${s.base.dice}${s.base.die}`,
                s.base.attackRolls,
                s.damageType,
                s.delivery,
                s.range,
            ]),
        ).toEqual([
            ['Fire Bolt', '1d10', 1, 'fire', 'ranged', '18 m'],
            ['Ray of Frost', '1d8', 1, 'cold', 'ranged', '18 m'],
            ['Bone Chill', '1d8', 1, 'necrotic', 'ranged', '18 m'],
            ['Shocking Grasp', '1d8', 1, 'lightning', 'melee', '1.5 m'],
            ['Thorn Whip', '1d6', 1, 'piercing', 'melee', '9 m'],
            ['Eldritch Blast', '1d10', 1, 'force', 'ranged', '18 m'],
        ]);
        expect(new Set(SPELL_IDS).size).toBe(SPELLS.length);
    });

    test('Eldritch Blast alone grows beams and takes Agonising Blast; the rest grow dice', () => {
        expect(
            SPELLS.map((s) => [s.id, s.perCantripTier, s.agonisingBlast, s.rollsName]),
        ).toEqual([
            ['fire_bolt', { dice: 1, attackRolls: 0 }, false, 'attack rolls'],
            ['ray_of_frost', { dice: 1, attackRolls: 0 }, false, 'attack rolls'],
            ['bone_chill', { dice: 1, attackRolls: 0 }, false, 'attack rolls'],
            ['shocking_grasp', { dice: 1, attackRolls: 0 }, false, 'attack rolls'],
            ['thorn_whip', { dice: 1, attackRolls: 0 }, false, 'attack rolls'],
            ['eldritch_blast', { dice: 0, attackRolls: 1 }, true, 'beams'],
        ]);
    });

    test('looks spells up by id, and rejects unknown ones', () => {
        expect(spellById('eldritch_blast').name).toBe('Eldritch Blast');
        expect(() => spellById('produce_flame')).toThrow('Unknown spell: produce_flame');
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
        const at = (id: string, level: number) => spellAttackAt(spellById(id), level);

        expect([4, 5, 10].map((level) => at('fire_bolt', level))).toEqual([
            { name: 'Fire Bolt', damageType: 'fire', agonisingBlast: false, dice: 1, die: 'd10', attackRolls: 1 },
            { name: 'Fire Bolt', damageType: 'fire', agonisingBlast: false, dice: 2, die: 'd10', attackRolls: 1 },
            { name: 'Fire Bolt', damageType: 'fire', agonisingBlast: false, dice: 3, die: 'd10', attackRolls: 1 },
        ]);
        expect([4, 5, 10].map((level) => at('eldritch_blast', level))).toEqual([
            { name: 'Eldritch Blast', damageType: 'force', agonisingBlast: true, dice: 1, die: 'd10', attackRolls: 1 },
            { name: 'Eldritch Blast', damageType: 'force', agonisingBlast: true, dice: 1, die: 'd10', attackRolls: 2 },
            { name: 'Eldritch Blast', damageType: 'force', agonisingBlast: true, dice: 1, die: 'd10', attackRolls: 3 },
        ]);
    });
});

describe('spell growth is generic', () => {
    // Not a BG3 spell: it grows dice and attack rolls together, which no
    // cantrip does, to show the shape isn't limited to the catalog's cases.
    const lance: SpellDefinition = {
        id: 'test_lance' as SpellId,
        name: 'Test Lance',
        damageType: 'radiant',
        base: { dice: 2, die: 'd6', attackRolls: 2 },
        perCantripTier: { dice: 1, attackRolls: 1 },
        agonisingBlast: false,
        rollsName: 'lances',
        delivery: 'ranged',
        range: '9 m',
    };

    test('each step adds its dice and attack rolls, and the die stays', () => {
        expect(grow(lance.base, lance.perCantripTier, 0)).toEqual(lance.base);
        expect(grow(lance.base, { dice: 3, attackRolls: 0 }, 2)).toEqual({ dice: 8, die: 'd6', attackRolls: 2 });
        expect(grow(lance.base, { dice: 0, attackRolls: 2 }, 2)).toEqual({ dice: 2, die: 'd6', attackRolls: 6 });
    });

    test('a definition resolves at each cantrip tier', () => {
        expect([1, 5, 10].map((level) => spellAttackAt(lance, level))).toEqual([
            { name: 'Test Lance', damageType: 'radiant', agonisingBlast: false, dice: 2, die: 'd6', attackRolls: 2 },
            { name: 'Test Lance', damageType: 'radiant', agonisingBlast: false, dice: 3, die: 'd6', attackRolls: 3 },
            { name: 'Test Lance', damageType: 'radiant', agonisingBlast: false, dice: 4, die: 'd6', attackRolls: 4 },
        ]);
    });
});

describe('custom save spells', () => {
    test('keep their numbers, and a blank name falls back', () => {
        const save = {
            name: ' Fireball ',
            dice: 8,
            die: 'd6',
            damageType: 'fire',
            ability: 'dexterity',
            onSuccess: 'half',
        } as const;

        expect(customSpellSave(save)).toEqual({ ...save, name: 'Fireball' });
        expect(customSpellSave({ ...save, name: '  ' }).name).toBe('Custom save spell');
    });
});
