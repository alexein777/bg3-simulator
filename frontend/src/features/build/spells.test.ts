import { describe, expect, test } from 'vitest';

import type { DamageType } from '../../api/types';
import {
    SPELLS,
    SPELL_IDS,
    cantripTier,
    customSpellSave,
    grow,
    SAVE_SPELL_IDS,
    isSaveSpellId,
    spellAttackAt,
    spellById,
    spellSaveAt,
    spellVariant,
    type SpellSave,
    type SpellAttack,
    type SpellDefinition,
    type SpellId,
} from './spells';

describe('spell catalog', () => {
    test('pins the BG3 numbers (bg3.wiki: cantrips 2026-11-09, leveled spells 2026-11-29)', () => {
        expect(
            SPELLS.map((s) => [
                s.name,
                s.level,
                `${s.base.dice}${s.base.die}`,
                s.base.attackRolls,
                s.damageType,
                s.delivery,
                s.range,
            ]),
        ).toEqual([
            ['Fire Bolt', 0, '1d10', 1, 'fire', 'ranged', '18 m'],
            ['Ray of Frost', 0, '1d8', 1, 'cold', 'ranged', '18 m'],
            ['Bone Chill', 0, '1d8', 1, 'necrotic', 'ranged', '18 m'],
            ['Shocking Grasp', 0, '1d8', 1, 'lightning', 'melee', '1.5 m'],
            ['Thorn Whip', 0, '1d6', 1, 'piercing', 'melee', '9 m'],
            ['Eldritch Blast', 0, '1d10', 1, 'force', 'ranged', '18 m'],
            ['Guiding Bolt', 1, '4d6', 1, 'radiant', 'ranged', '18 m'],
            ['Chromatic Orb', 1, '3d8', 1, 'thunder', 'ranged', '18 m'],
            ['Inflict Wounds', 1, '3d10', 1, 'necrotic', 'melee', '1.5 m'],
            ['Scorching Ray', 2, '2d6', 3, 'fire', 'ranged', '18 m'],
            ['Sacred Flame', 0, '1d8', 1, 'radiant', 'ranged', '18 m'],
            ['Toll the Dead', 0, '1d12', 1, 'necrotic', 'ranged', '18 m'],
            ['Fireball', 3, '8d6', 1, 'fire', 'ranged', '18 m'],
        ]);
        expect(new Set(SPELL_IDS).size).toBe(SPELLS.length);
    });

    test('Eldritch Blast grows beams and Scorching Ray rays; the rest grow dice', () => {
        expect(SPELLS.map((s) => [s.id, s.growth, s.agonisingBlast, s.rollsName])).toEqual([
            ['fire_bolt', { dice: 1, attackRolls: 0 }, false, 'attack rolls'],
            ['ray_of_frost', { dice: 1, attackRolls: 0 }, false, 'attack rolls'],
            ['bone_chill', { dice: 1, attackRolls: 0 }, false, 'attack rolls'],
            ['shocking_grasp', { dice: 1, attackRolls: 0 }, false, 'attack rolls'],
            ['thorn_whip', { dice: 1, attackRolls: 0 }, false, 'attack rolls'],
            ['eldritch_blast', { dice: 0, attackRolls: 1 }, true, 'beams'],
            ['guiding_bolt', { dice: 1, attackRolls: 0 }, false, 'attack rolls'],
            ['chromatic_orb', { dice: 1, attackRolls: 0 }, false, 'attack rolls'],
            ['inflict_wounds', { dice: 1, attackRolls: 0 }, false, 'attack rolls'],
            ['scorching_ray', { dice: 0, attackRolls: 1 }, false, 'rays'],
            ['sacred_flame', { dice: 1, attackRolls: 0 }, false, 'attack rolls'],
            ['toll_the_dead', { dice: 1, attackRolls: 0 }, false, 'attack rolls'],
            ['fireball', { dice: 1, attackRolls: 0 }, false, 'attack rolls'],
        ]);
    });

    test('Sacred Flame, Toll the Dead and Fireball force saves (bg3.wiki, 2026-11-29); the rest attack', () => {
        expect(SPELLS.filter((s) => s.save).map((s) => [s.id, s.save, s.fullHealthDie])).toEqual([
            ['sacred_flame', { ability: 'dexterity', onSuccess: 'none' }, undefined],
            ['toll_the_dead', { ability: 'wisdom', onSuccess: 'none' }, 'd8'],
            ['fireball', { ability: 'dexterity', onSuccess: 'half' }, undefined],
        ]);
        expect(SAVE_SPELL_IDS).toEqual(['sacred_flame', 'toll_the_dead', 'fireball']);
        expect(isSaveSpellId('fireball')).toBe(true);
        expect(isSaveSpellId('fire_bolt')).toBe(false);
        expect(isSaveSpellId('custom_save')).toBe(false);
    });

    test('Chromatic Orb: 3d8 thunder, or 2d8 of five other types; nothing else has variants', () => {
        expect(spellById('chromatic_orb').variants).toEqual([
            { damageType: 'thunder', dice: 3 },
            { damageType: 'acid', dice: 2 },
            { damageType: 'cold', dice: 2 },
            { damageType: 'fire', dice: 2 },
            { damageType: 'lightning', dice: 2 },
            { damageType: 'poison', dice: 2 },
        ]);
        expect(SPELLS.filter((s) => s.variants !== undefined).map((s) => s.id)).toEqual(['chromatic_orb']);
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
        level: 0,
        damageType: 'radiant',
        base: { dice: 2, die: 'd6', attackRolls: 2 },
        growth: { dice: 1, attackRolls: 1 },
        agonisingBlast: false,
        rollsName: 'lances',
        delivery: 'ranged',
        range: '9 m',
    };

    test('each step adds its dice and attack rolls, and the die stays', () => {
        expect(grow(lance.base, lance.growth, 0)).toEqual(lance.base);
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

describe('leveled spells grow with the slot', () => {
    const at = (id: string, slot?: number, damageType?: DamageType) =>
        spellAttackAt(spellById(id), 3, { slot, damageType });
    const rolls = (attack: SpellAttack) => `${attack.attackRolls} x ${attack.dice}${attack.die} ${attack.damageType}`;

    test.each([
        ['scorching_ray', 2, '3 x 2d6 fire'],
        ['scorching_ray', 3, '4 x 2d6 fire'],
        ['scorching_ray', 4, '5 x 2d6 fire'],
        ['scorching_ray', 6, '7 x 2d6 fire'],
        ['inflict_wounds', 1, '1 x 3d10 necrotic'],
        ['inflict_wounds', 6, '1 x 8d10 necrotic'],
        ['guiding_bolt', 1, '1 x 4d6 radiant'],
        ['guiding_bolt', 6, '1 x 9d6 radiant'],
        ['chromatic_orb', 1, '1 x 3d8 thunder'],
        ['chromatic_orb', 4, '1 x 6d8 thunder'],
    ] as const)('%s with a level %i slot rolls %s', (id, slot, expected) => {
        expect(rolls(at(id, slot))).toBe(expected);
    });

    test('a leveled spell is cast at its own level by default, whatever the character level', () => {
        expect(at('scorching_ray')).toEqual(at('scorching_ray', 2));
        expect(spellAttackAt(spellById('guiding_bolt'), 12)).toEqual(spellAttackAt(spellById('guiding_bolt'), 1));
    });

    test("Chromatic Orb's type picks its dice, and the slot adds 1d8 to either", () => {
        expect(rolls(at('chromatic_orb', 1, 'fire'))).toBe('1 x 2d8 fire');
        expect(rolls(at('chromatic_orb', 3, 'fire'))).toBe('1 x 4d8 fire');
        expect(rolls(at('chromatic_orb', 3, 'thunder'))).toBe('1 x 5d8 thunder');
        expect(spellVariant(spellById('chromatic_orb'))).toEqual({ damageType: 'thunder', dice: 3 });
        expect(spellVariant(spellById('fire_bolt'))).toBeNull();
    });

    test.each([
        ['scorching_ray', { slot: 1 }, 'Scorching Ray needs a slot from level 2 to 6, not 1'],
        ['guiding_bolt', { slot: 7 }, 'Guiding Bolt needs a slot from level 1 to 6, not 7'],
        ['guiding_bolt', { slot: 2.5 }, 'Guiding Bolt needs a slot from level 1 to 6, not 2.5'],
        ['fire_bolt', { slot: 1 }, 'Fire Bolt is a cantrip: it takes no spell slot'],
        ['chromatic_orb', { damageType: 'radiant' }, "Chromatic Orb can't deal radiant damage"],
        ['inflict_wounds', { damageType: 'fire' }, 'Inflict Wounds has no damage type to choose'],
    ] as const)('%s with %j is rejected', (id, choices, message) => {
        expect(() => spellAttackAt(spellById(id), 5, choices)).toThrow(message);
    });
});

describe('save spells', () => {
    const hurt = { hurt: true };
    const fresh = { hurt: false };
    const save = (id: string, level: number, target = hurt, slot?: number) =>
        spellSaveAt(spellById(id), level, { slot }, target);
    const dice = (s: SpellSave) => `${s.dice}${s.die} ${s.damageType}`;

    test('resolve to the save, its damage and what a success does', () => {
        expect(save('fireball', 5)).toEqual({
            name: 'Fireball',
            dice: 8,
            die: 'd6',
            damageType: 'fire',
            ability: 'dexterity',
            onSuccess: 'half',
        });
        expect(save('sacred_flame', 1)).toMatchObject({ ability: 'dexterity', onSuccess: 'none' });
    });

    test.each([
        ['sacred_flame', 1, hurt, '1d8 radiant'],
        ['sacred_flame', 5, hurt, '2d8 radiant'],
        ['sacred_flame', 10, fresh, '3d8 radiant'],
        ['toll_the_dead', 1, hurt, '1d12 necrotic'],
        ['toll_the_dead', 1, fresh, '1d8 necrotic'],
        ['toll_the_dead', 5, hurt, '2d12 necrotic'],
        ['toll_the_dead', 10, fresh, '3d8 necrotic'],
    ] as const)('%s at character level %i (target %j) rolls %s', (id, level, target, expected) => {
        expect(dice(save(id, level, target))).toBe(expected);
    });

    test('Fireball gains 1d6 per slot above 3rd, and only Toll the Dead cares about health', () => {
        expect(dice(save('fireball', 5, hurt, 4))).toBe('9d6 fire');
        expect(dice(save('fireball', 12, fresh, 6))).toBe('11d6 fire');
        expect(() => save('fireball', 5, hurt, 2)).toThrow('Fireball needs a slot from level 3 to 6, not 2');
    });

    test('attack and save spells each resolve only their own way', () => {
        expect(() => spellAttackAt(spellById('fireball'), 5)).toThrow('Fireball makes the target save: it has no attack roll');
        expect(() => spellSaveAt(spellById('fire_bolt'), 5, {}, hurt)).toThrow(
            "Fire Bolt makes an attack roll: the target doesn't save",
        );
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
