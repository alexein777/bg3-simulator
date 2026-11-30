import { describe, expect, test } from 'vitest';

import {
    DEFAULT_SCENARIO,
    addAttack,
    addDefense,
    addSpell,
    canAddAttack,
    canAddSpell,
    equipMainHand,
    equipOffHand,
    fillTurn,
    makesAttackRolls,
    moveAttack,
    nextUndefendedType,
    removeAttack,
    removeDefense,
    setAllRollModes,
    setOffHand,
    setRollMode,
    setSpell,
    setSpellSlot,
    setSpellVariant,
    turnResources,
    updateAbilities,
    updateCharacter,
    updateCustomSave,
    updateCustomSpell,
    updateDefense,
    updateFeats,
    updateMainHand,
    updateOffHandWeapon,
    updateTargetSave,
    updateTurn,
    type Build,
    type Scenario,
} from './model';
import { CHAMPION_FIGHTER, THIEF_ROGUE } from './presets';
import { TARGET_DAMAGE_TYPES } from './rules';

const ROGUE = THIEF_ROGUE.build;
const FIGHTER = CHAMPION_FIGHTER.build;

function withoutAttacks(build: Build): Build {
    return { ...build, turn: { ...build.turn, attacks: [] } };
}

/** Each item's roll mode; a save has none. */
function rollModes(build: Build): (string | null)[] {
    return build.turn.attacks.map((a) => (makesAttackRolls(a) ? a.rollMode : null));
}

function hands(build: Build): string[] {
    return build.turn.attacks.map((a) => (a.kind === 'weapon' ? a.hand : a.spellId));
}

describe('turnResources', () => {
    test('counts one action and one bonus action by default', () => {
        expect(turnResources(FIGHTER)).toEqual({
            actions: 1,
            usedActions: 1,
            extraAttacksLeft: 0,
            actionAttacks: 1,
            usedActionAttacks: 1,
            mainHandAttacks: 1,
            spells: 0,
            bonusActions: 1,
            usedBonusActions: 0,
        });
    });

    test('adds Fast Hands, Action Surge and Extra Attack', () => {
        const build = updateTurn(updateCharacter(ROGUE, { attacksPerAction: 2 }), {
            actionSurge: true,
        });
        expect(turnResources(build)).toEqual({
            actions: 2,
            usedActions: 1,
            extraAttacksLeft: 1,
            actionAttacks: 4,
            usedActionAttacks: 1,
            mainHandAttacks: 1,
            spells: 0,
            bonusActions: 2,
            usedBonusActions: 2,
        });
    });
});

describe('canAddAttack', () => {
    test('needs a free action attack for the main hand', () => {
        expect(canAddAttack(FIGHTER, 'main')).toBe(false);
        expect(canAddAttack(updateCharacter(FIGHTER, { attacksPerAction: 2 }), 'main')).toBe(
            true,
        );
    });

    test('needs an off-hand weapon and a free bonus action for the off hand', () => {
        expect(canAddAttack(FIGHTER, 'off')).toBe(false);
        expect(canAddAttack(ROGUE, 'off')).toBe(false);
        expect(canAddAttack(removeAttack(ROGUE, 'attack-3'), 'off')).toBe(true);
    });
});

describe('attack list transitions', () => {
    test('addAttack appends with a new id and copies the last roll mode', () => {
        const advantaged = setAllRollModes(removeAttack(ROGUE, 'attack-1'), 'advantage');
        const added = addAttack(advantaged, 'main');

        expect(added.turn.attacks.map((a) => a.id)).toEqual(['attack-2', 'attack-3', 'attack-4']);
        expect(added.turn.attacks[2]).toEqual({
            id: 'attack-4',
            kind: 'weapon',
            hand: 'main',
            rollMode: 'advantage',
        });
        expect(addAttack(withoutAttacks(ROGUE), 'main').turn.attacks).toEqual([
            { id: 'attack-1', kind: 'weapon', hand: 'main', rollMode: 'normal' },
        ]);
    });

    test('removeAttack drops only that attack and leaves the original untouched', () => {
        const removed = removeAttack(ROGUE, 'attack-2');
        expect(removed.turn.attacks.map((a) => a.id)).toEqual(['attack-1', 'attack-3']);
        expect(ROGUE.turn.attacks).toHaveLength(3);
    });

    test('moveAttack swaps neighbours and ignores moves past either end', () => {
        expect(hands(moveAttack(ROGUE, 'attack-2', -1))).toEqual(['off', 'main', 'off']);
        expect(moveAttack(ROGUE, 'attack-1', -1)).toBe(ROGUE);
        expect(moveAttack(ROGUE, 'attack-3', 1)).toBe(ROGUE);
        expect(moveAttack(ROGUE, 'missing', 1)).toBe(ROGUE);
    });

    test('setRollMode changes one attack and setAllRollModes changes every attack', () => {
        const one = setRollMode(ROGUE, 'attack-2', 'disadvantage');
        expect(rollModes(one)).toEqual([
            'normal',
            'disadvantage',
            'normal',
        ]);
        const all = setAllRollModes(one, 'advantage');
        expect(rollModes(all)).toEqual([
            'advantage',
            'advantage',
            'advantage',
        ]);
    });

    test('fillTurn spends every action, then every bonus action', () => {
        expect(hands(fillTurn(withoutAttacks(ROGUE)))).toEqual(['main', 'off', 'off']);
        expect(hands(fillTurn(withoutAttacks(FIGHTER)))).toEqual(['main']);

        const surging = updateTurn(updateCharacter(FIGHTER, { attacksPerAction: 2 }), {
            actionSurge: true,
        });
        expect(hands(fillTurn(surging))).toEqual(['main', 'main', 'main', 'main']);
    });
});

describe('equipment transitions', () => {
    test('a two-handed main-hand weapon empties the off hand', () => {
        const equipped = equipMainHand(ROGUE, 'greatsword');
        expect(equipped.offHand).toEqual({ kind: 'empty' });
        expect(equipped.mainHand).toEqual({
            weaponId: 'greatsword',
            enchantment: 1,
            extraDamage: [],
        });
    });

    test('a one-handed main-hand weapon keeps the off hand', () => {
        expect(equipMainHand(ROGUE, 'shortsword').offHand).toBe(ROGUE.offHand);
    });

    test('equipOffHand holds nothing, a shield, or a weapon that keeps its enchantment', () => {
        expect(equipOffHand(ROGUE, 'shield').offHand).toEqual({ kind: 'shield' });
        expect(equipOffHand(ROGUE, 'empty').offHand).toEqual({ kind: 'empty' });
        expect(equipOffHand(ROGUE, 'scimitar').offHand).toEqual({
            kind: 'weapon',
            weapon: { weaponId: 'scimitar', enchantment: 1, extraDamage: [] },
        });
        expect(equipOffHand(FIGHTER, 'dagger').offHand).toEqual({
            kind: 'weapon',
            weapon: { weaponId: 'dagger', enchantment: 0, extraDamage: [] },
        });
        expect(() => equipOffHand(ROGUE, 'lightsaber')).toThrow('Unknown weapon: lightsaber');
    });

    test('updateOffHandWeapon changes an off-hand weapon and ignores an empty hand', () => {
        const changed = updateOffHandWeapon(ROGUE, { enchantment: 3 });
        expect(changed.offHand).toEqual({
            kind: 'weapon',
            weapon: { weaponId: 'dagger', enchantment: 3, extraDamage: [] },
        });
        expect(updateOffHandWeapon(FIGHTER, { enchantment: 3 })).toBe(FIGHTER);
    });

    test('updateMainHand and setOffHand replace only their slot', () => {
        const enchanted = updateMainHand(FIGHTER, { enchantment: 3 });
        expect(enchanted.mainHand.enchantment).toBe(3);
        expect(enchanted.mainHand.weaponId).toBe('greataxe');

        const shielded = setOffHand(ROGUE, { kind: 'shield' });
        expect(shielded.offHand).toEqual({ kind: 'shield' });
        expect(shielded.mainHand).toBe(ROGUE.mainHand);
    });
});

test('updateCharacter, updateAbilities and updateFeats merge changes immutably', () => {
    const changed = updateFeats(
        updateAbilities(updateCharacter(ROGUE, { level: 5 }), { wisdom: 16, dexterity: 20 }),
        { sharpshooter: true },
    );

    expect(changed.character.level).toBe(5);
    expect(changed.character.abilities).toEqual({
        ...ROGUE.character.abilities,
        wisdom: 16,
        dexterity: 20,
    });
    expect(changed.character.feats).toEqual({ ...ROGUE.character.feats, sharpshooter: true });
    expect(ROGUE.character.level).toBe(4);
    expect(ROGUE.character.abilities.dexterity).toBe(18);
    expect(ROGUE.character.feats.sharpshooter).toBe(false);
});

describe('target defenses', () => {
    const resisting = (...types: Scenario['defenses'][number]['damageType'][]): Scenario => ({
        ...DEFAULT_SCENARIO,
        defenses: types.map((damageType) => ({ damageType, defense: 'resistant' })),
    });

    test('adding a defense resists the first damage type not listed yet', () => {
        expect(addDefense(DEFAULT_SCENARIO).defenses).toEqual([{ damageType: 'slashing', defense: 'resistant' }]);
        expect(addDefense(resisting('slashing', 'bludgeoning')).defenses[2]).toEqual({
            damageType: 'piercing',
            defense: 'resistant',
        });
    });

    test('once every damage type has a defense, adding does nothing', () => {
        const full = resisting(...TARGET_DAMAGE_TYPES);

        expect(nextUndefendedType(full.defenses)).toBeNull();
        expect(addDefense(full)).toBe(full);
    });

    test('a defense can change its kind or its damage type', () => {
        const scenario = resisting('slashing', 'fire');

        expect(updateDefense(scenario, 1, { defense: 'vulnerable' }).defenses).toEqual([
            { damageType: 'slashing', defense: 'resistant' },
            { damageType: 'fire', defense: 'vulnerable' },
        ]);
        expect(updateDefense(scenario, 0, { damageType: 'poison' }).defenses[0].damageType).toBe('poison');
        expect(updateDefense(scenario, 5, { damageType: 'poison' })).toBe(scenario);
    });

    test('taking a type another row has swaps the two, so no type is listed twice', () => {
        const scenario = updateDefense(resisting('slashing', 'fire'), 1, { defense: 'immune' });

        expect(updateDefense(scenario, 0, { damageType: 'fire' }).defenses).toEqual([
            { damageType: 'fire', defense: 'resistant' },
            { damageType: 'slashing', defense: 'immune' },
        ]);
    });

    test('removing a defense keeps the others in order', () => {
        expect(removeDefense(resisting('slashing', 'fire', 'cold'), 1).defenses).toEqual(
            resisting('slashing', 'cold').defenses,
        );
    });
});

describe('spells in the turn', () => {
    const caster = (attacksPerAction = 1, actionSurge = false) =>
        updateTurn(updateCharacter(withoutAttacks(FIGHTER), { attacksPerAction }), { actionSurge });

    test('addSpell appends the default cantrip, then repeats the last spell and roll mode', () => {
        const first = addSpell(caster());
        expect(first.turn.attacks).toEqual([
            { id: 'attack-1', kind: 'spell', spellId: 'fire_bolt', rollMode: 'normal' },
        ]);

        const blast = setRollMode(setSpell(first, 'attack-1', 'eldritch_blast'), 'attack-1', 'advantage');
        const second = addSpell(updateTurn(blast, { actionSurge: true }));
        expect(second.turn.attacks[1]).toEqual({
            id: 'attack-2',
            kind: 'spell',
            spellId: 'eldritch_blast',
            rollMode: 'advantage',
        });
    });

    test('setSpell changes only that cast, ignores weapon attacks and rejects unknown spells', () => {
        const build = addSpell(addAttack(caster(1, true), 'main'));

        expect(setSpell(build, 'attack-1', 'thorn_whip')).toEqual(build);
        expect(setSpell(build, 'attack-2', 'thorn_whip').turn.attacks[1]).toMatchObject({
            spellId: 'thorn_whip',
        });
        expect(() => setSpell(build, 'attack-2', 'wish' as never)).toThrow('Unknown spell: wish');
    });

    test('a spell takes a whole action, counted as attacks-per-action weapon attacks', () => {
        const build = addSpell(addAttack(caster(2, true), 'main'));

        expect(turnResources(build)).toMatchObject({
            actions: 2,
            usedActions: 2,
            extraAttacksLeft: 1,
            actionAttacks: 4,
            usedActionAttacks: 3,
            mainHandAttacks: 1,
            spells: 1,
        });
    });

    test.each([
        // [attacks per action, Action Surge, plan, can add an attack, can add a spell]
        [1, false, [], true, true],
        [1, false, ['spell'], false, false],
        [2, false, ['main'], true, false],
        [2, false, ['main', 'main'], false, false],
        [2, true, ['main'], true, true],
        [2, true, ['main', 'spell'], true, false],
        [2, true, ['spell', 'spell'], false, false],
        [3, true, ['main', 'main', 'main', 'main'], true, false],
        // Off-hand attacks use bonus actions, never an action.
        [1, true, ['spell', 'off'], true, true],
    ] as const)(
        '%i per action, Action Surge %s, %j: attack %s, spell %s',
        (perAction, surge, plan, attack, spell) => {
            let build = caster(perAction, surge);
            for (const item of plan) {
                build = item === 'spell' ? addSpell(build) : addAttack(build, item);
            }

            expect(canAddAttack(build, 'main')).toBe(attack);
            expect(canAddSpell(build)).toBe(spell);
        },
    );

    test('fillTurn adds weapon attacks around spells already planned', () => {
        const build = addSpell(caster(2, true));

        expect(hands(fillTurn(build))).toEqual(['fire_bolt', 'main', 'main']);
    });
});

describe('custom spell attacks', () => {
    // Fighter 5 with Action Surge: two actions, two attacks per Attack action.
    const caster = () =>
        updateTurn(updateCharacter(withoutAttacks(FIGHTER), { level: 5, attacksPerAction: 2 }), {
            actionSurge: true,
        });

    test('picking custom starts from what the cast rolled at the character level', () => {
        const fireBolt = setRollMode(addSpell(caster()), 'attack-1', 'advantage');
        const blast = setSpell(fireBolt, 'attack-1', 'eldritch_blast');

        expect(setSpell(fireBolt, 'attack-1', 'custom').turn.attacks[0]).toEqual({
            id: 'attack-1',
            kind: 'spell',
            spellId: 'custom',
            custom: { name: 'Custom spell', dice: 2, die: 'd10', damageType: 'fire', attackRolls: 1 },
            rollMode: 'advantage',
        });
        expect(setSpell(blast, 'attack-1', 'custom').turn.attacks[0]).toMatchObject({
            custom: { name: 'Custom spell', dice: 1, die: 'd10', damageType: 'force', attackRolls: 2 },
        });
    });

    test('picking custom again keeps the numbers; a catalog spell drops them', () => {
        const custom = updateCustomSpell(setSpell(addSpell(caster()), 'attack-1', 'custom'), 'attack-1', {
            dice: 4,
        });

        expect(setSpell(custom, 'attack-1', 'custom')).toEqual(custom);
        expect(setSpell(custom, 'attack-1', 'thorn_whip').turn.attacks[0]).toEqual({
            id: 'attack-1',
            kind: 'spell',
            spellId: 'thorn_whip',
            rollMode: 'normal',
        });
    });

    test('editing changes only that custom cast', () => {
        let build = addSpell(addAttack(caster(), 'main'));
        build = addSpell(updateTurn(build, { actionSurge: true }));
        build = setSpell(build, 'attack-2', 'custom');

        const edited = updateCustomSpell(build, 'attack-2', { name: 'Witch Bolt', die: 'd12', attackRolls: 3 });

        expect(edited.turn.attacks[1]).toMatchObject({
            custom: { name: 'Witch Bolt', dice: 2, die: 'd12', damageType: 'fire', attackRolls: 3 },
        });
        expect(edited.turn.attacks[0]).toBe(build.turn.attacks[0]);
        expect(edited.turn.attacks[2]).toBe(build.turn.attacks[2]);
        // The weapon attack and the catalog cast ignore custom edits.
        expect(updateCustomSpell(build, 'attack-1', { dice: 9 })).toEqual(build);
        expect(updateCustomSpell(build, 'attack-3', { dice: 9 })).toEqual(build);
    });

    test('adding a spell after a custom one repeats its numbers, as a separate copy', () => {
        const custom = updateCustomSpell(setSpell(addSpell(caster()), 'attack-1', 'custom'), 'attack-1', {
            name: 'Lance',
        });
        const twice = addSpell(custom);
        const [first, second] = twice.turn.attacks;

        expect(second).toEqual({ ...first, id: 'attack-2' });
        expect(updateCustomSpell(twice, 'attack-2', { dice: 7 }).turn.attacks[0]).toEqual(first);
    });

    test('a custom cast takes a whole action like any spell', () => {
        const custom = setSpell(addSpell(caster()), 'attack-1', 'custom');

        expect(turnResources(custom)).toEqual(turnResources(addSpell(caster())));
        expect(canAddSpell(custom)).toBe(true);
        expect(canAddSpell(addSpell(custom))).toBe(false);
    });
});

describe('custom saving-throw spells', () => {
    // Fighter 5 with Action Surge: two actions, two attacks per Attack action.
    const caster = () =>
        updateTurn(updateCharacter(withoutAttacks(FIGHTER), { level: 5, attacksPerAction: 2 }), {
            actionSurge: true,
        });
    const FIREBALL = {
        name: 'Fireball',
        dice: 8,
        die: 'd6',
        damageType: 'fire',
        ability: 'dexterity',
        onSuccess: 'half',
    } as const;

    test('picking a save starts from the dice and type the cast rolled, with no roll mode', () => {
        const fireBolt = setRollMode(addSpell(caster()), 'attack-1', 'advantage');
        const blast = setSpell(fireBolt, 'attack-1', 'eldritch_blast');

        expect(setSpell(fireBolt, 'attack-1', 'custom_save').turn.attacks[0]).toEqual({
            id: 'attack-1',
            kind: 'spell',
            spellId: 'custom_save',
            save: {
                name: 'Custom save spell',
                dice: 2,
                die: 'd10',
                damageType: 'fire',
                ability: 'dexterity',
                onSuccess: 'half',
            },
        });
        // A save has no attack rolls: Eldritch Blast's two beams become one roll of damage.
        expect(setSpell(blast, 'attack-1', 'custom_save').turn.attacks[0]).toMatchObject({
            save: { dice: 1, die: 'd10', damageType: 'force' },
        });
    });

    test('a save turned back into a spell attack takes the last attack roll mode', () => {
        let build = setRollMode(addAttack(caster(), 'main'), 'attack-1', 'advantage');
        build = updateCustomSave(setSpell(addSpell(build), 'attack-2', 'custom_save'), 'attack-2', FIREBALL);

        expect(setSpell(build, 'attack-2', 'custom').turn.attacks[1]).toEqual({
            id: 'attack-2',
            kind: 'spell',
            spellId: 'custom',
            custom: { name: 'Custom spell', dice: 8, die: 'd6', damageType: 'fire', attackRolls: 1 },
            rollMode: 'advantage',
        });
        expect(setSpell(build, 'attack-2', 'ray_of_frost').turn.attacks[1]).toEqual({
            id: 'attack-2',
            kind: 'spell',
            spellId: 'ray_of_frost',
            rollMode: 'advantage',
        });
        expect(setSpell(build, 'attack-2', 'custom_save')).toEqual(build);
        // From a custom attack, the save copies its dice too.
        const witchBolt = updateCustomSpell(setSpell(build, 'attack-2', 'custom'), 'attack-2', { dice: 3 });
        expect(setSpell(witchBolt, 'attack-2', 'custom_save').turn.attacks[1]).toMatchObject({
            save: { name: 'Custom save spell', dice: 3, die: 'd6', damageType: 'fire' },
        });
    });

    test('editing changes only that save', () => {
        let build = addSpell(addAttack(caster(), 'main'));
        build = setSpell(build, 'attack-2', 'custom_save');

        const edited = updateCustomSave(build, 'attack-2', { ability: 'wisdom', onSuccess: 'none' });

        expect(edited.turn.attacks[1]).toMatchObject({ save: { ability: 'wisdom', onSuccess: 'none' } });
        expect(edited.turn.attacks[0]).toBe(build.turn.attacks[0]);
        expect(updateCustomSave(build, 'attack-1', { dice: 9 })).toEqual(build);
        expect(updateCustomSave(setSpell(build, 'attack-2', 'custom'), 'attack-2', { dice: 9 })).toEqual(
            setSpell(build, 'attack-2', 'custom'),
        );
    });

    test('adding a spell after a save repeats it, as a separate copy', () => {
        const save = updateCustomSave(setSpell(addSpell(caster()), 'attack-1', 'custom_save'), 'attack-1', FIREBALL);
        const twice = addSpell(save);

        expect(twice.turn.attacks[1]).toEqual({ ...twice.turn.attacks[0], id: 'attack-2' });
        expect(updateCustomSave(twice, 'attack-2', { dice: 1 }).turn.attacks[0]).toEqual(save.turn.attacks[0]);
    });

    test('roll modes leave saves alone, and new attacks copy the last attack roll mode', () => {
        let build = setRollMode(addAttack(caster(), 'main'), 'attack-1', 'disadvantage');
        build = setSpell(addSpell(build), 'attack-2', 'custom_save');

        expect(setRollMode(build, 'attack-2', 'advantage')).toEqual(build);
        expect(rollModes(setAllRollModes(build, 'advantage'))).toEqual(['advantage', null]);
        expect(addAttack(build, 'main').turn.attacks[2]).toMatchObject({ rollMode: 'disadvantage' });
        const onlySave = setSpell(addSpell(caster()), 'attack-1', 'custom_save');
        expect(addAttack(onlySave, 'main').turn.attacks[1]).toMatchObject({ rollMode: 'normal' });
    });

    test('a save takes a whole action like any spell', () => {
        const save = setSpell(addSpell(caster()), 'attack-1', 'custom_save');

        expect(turnResources(save)).toEqual(turnResources(addSpell(caster())));
        expect(canAddSpell(addSpell(save))).toBe(false);
    });
});

describe("the target's save bonuses", () => {
    test('start at +0, and each changes on its own', () => {
        const scenario = updateTargetSave(DEFAULT_SCENARIO, 'dexterity', 4);

        expect(DEFAULT_SCENARIO.saves).toEqual({
            strength: 0,
            dexterity: 0,
            constitution: 0,
            intelligence: 0,
            wisdom: 0,
            charisma: 0,
        });
        expect(scenario.saves).toEqual({ ...DEFAULT_SCENARIO.saves, dexterity: 4 });
        expect(updateTargetSave(scenario, 'wisdom', -2).saves).toMatchObject({ dexterity: 4, wisdom: -2 });
        expect(DEFAULT_SCENARIO.saves.dexterity).toBe(0);
    });
});

describe('leveled spells: slot and damage type', () => {
    // Fighter 5 with Action Surge: two actions, two attacks per Attack action.
    const caster = () =>
        updateTurn(updateCharacter(withoutAttacks(FIGHTER), { level: 5, attacksPerAction: 2 }), {
            actionSurge: true,
        });
    const ray = () => setSpell(addSpell(caster()), 'attack-1', 'scorching_ray');

    test('a new leveled spell has no slot set: it is cast at its own level', () => {
        expect(ray().turn.attacks[0]).toEqual({ id: 'attack-1', kind: 'spell', spellId: 'scorching_ray', rollMode: 'normal' });
    });

    test('the slot and damage type are set per cast, and checked', () => {
        const upcast = setSpellSlot(ray(), 'attack-1', 4);
        const orb = setSpellVariant(setSpell(addSpell(caster()), 'attack-1', 'chromatic_orb'), 'attack-1', 'fire');

        expect(upcast.turn.attacks[0]).toMatchObject({ spellId: 'scorching_ray', slot: 4 });
        expect(orb.turn.attacks[0]).toMatchObject({ spellId: 'chromatic_orb', damageType: 'fire' });
        expect(setSpellSlot(orb, 'attack-1', 2).turn.attacks[0]).toMatchObject({ slot: 2, damageType: 'fire' });
        expect(() => setSpellSlot(ray(), 'attack-1', 1)).toThrow('Scorching Ray needs a slot from level 2 to 6, not 1');
        expect(() => setSpellVariant(orb, 'attack-1', 'radiant')).toThrow("Chromatic Orb can't deal radiant damage");
        expect(() => setSpellVariant(upcast, 'attack-1', 'cold')).toThrow('Scorching Ray has no damage type to choose');
    });

    test('slots and types touch only catalog spells', () => {
        const build = addSpell(addAttack(caster(), 'main'));
        const save = setSpell(build, 'attack-2', 'custom_save');
        const custom = setSpell(build, 'attack-2', 'custom');

        expect(setSpellSlot(build, 'attack-1', 3)).toEqual(build);
        expect(setSpellSlot(save, 'attack-2', 3)).toEqual(save);
        expect(setSpellVariant(custom, 'attack-2', 'fire')).toEqual(custom);
    });

    test('picking another spell drops the slot and type; picking the same keeps them', () => {
        const upcast = setSpellSlot(ray(), 'attack-1', 4);

        expect(setSpell(upcast, 'attack-1', 'scorching_ray')).toEqual(upcast);
        expect(setSpell(upcast, 'attack-1', 'inflict_wounds').turn.attacks[0]).toEqual({
            id: 'attack-1',
            kind: 'spell',
            spellId: 'inflict_wounds',
            rollMode: 'normal',
        });
    });

    test('adding a spell repeats the last one with its slot and type', () => {
        const orb = setSpellSlot(
            setSpellVariant(setSpell(addSpell(caster()), 'attack-1', 'chromatic_orb'), 'attack-1', 'cold'),
            'attack-1',
            3,
        );

        expect(addSpell(orb).turn.attacks[1]).toEqual({ ...orb.turn.attacks[0], id: 'attack-2' });
    });

    test('a custom copy keeps the upcast numbers', () => {
        const upcast = setSpellSlot(ray(), 'attack-1', 4);
        const orb = setSpellVariant(setSpell(addSpell(caster()), 'attack-1', 'chromatic_orb'), 'attack-1', 'fire');

        expect(setSpell(upcast, 'attack-1', 'custom').turn.attacks[0]).toMatchObject({
            custom: { name: 'Custom spell', dice: 2, die: 'd6', damageType: 'fire', attackRolls: 5 },
        });
        expect(setSpell(orb, 'attack-1', 'custom_save').turn.attacks[0]).toMatchObject({
            save: { dice: 2, die: 'd8', damageType: 'fire' },
        });
    });
});

describe('save spells from the catalog', () => {
    // Fighter 5 with Action Surge: two actions, two attacks per Attack action.
    const caster = () =>
        updateTurn(updateCharacter(withoutAttacks(FIGHTER), { level: 5, attacksPerAction: 2 }), {
            actionSurge: true,
        });

    test('a save spell has no roll mode; an attack spell picked after it takes the last one', () => {
        let build = setRollMode(addAttack(caster(), 'main'), 'attack-1', 'advantage');
        build = setSpell(addSpell(build), 'attack-2', 'fireball');

        expect(build.turn.attacks[1]).toEqual({ id: 'attack-2', kind: 'spell', spellId: 'fireball' });
        expect(setSpell(build, 'attack-2', 'fire_bolt').turn.attacks[1]).toMatchObject({ rollMode: 'advantage' });
        expect(setSpell(build, 'attack-2', 'toll_the_dead').turn.attacks[1]).toEqual({
            id: 'attack-2',
            kind: 'spell',
            spellId: 'toll_the_dead',
        });
        expect(rollModes(setAllRollModes(build, 'disadvantage'))).toEqual(['disadvantage', null]);
        expect(setRollMode(build, 'attack-2', 'advantage')).toEqual(build);
    });

    test("Fireball takes a slot from 3rd, and adding a spell repeats it with its slot", () => {
        const fireball = setSpellSlot(setSpell(addSpell(caster()), 'attack-1', 'fireball'), 'attack-1', 5);

        expect(fireball.turn.attacks[0]).toEqual({ id: 'attack-1', kind: 'spell', spellId: 'fireball', slot: 5 });
        expect(addSpell(fireball).turn.attacks[1]).toEqual({ id: 'attack-2', kind: 'spell', spellId: 'fireball', slot: 5 });
        expect(() => setSpellSlot(fireball, 'attack-1', 2)).toThrow('Fireball needs a slot from level 3 to 6, not 2');
    });

    test('a custom copy keeps the save, what a success does, and the upcast dice', () => {
        const fireball = setSpellSlot(setSpell(addSpell(caster()), 'attack-1', 'fireball'), 'attack-1', 4);
        const toll = setSpell(addSpell(caster()), 'attack-1', 'toll_the_dead');

        expect(setSpell(fireball, 'attack-1', 'custom_save').turn.attacks[0]).toEqual({
            id: 'attack-1',
            kind: 'spell',
            spellId: 'custom_save',
            save: { name: 'Custom save spell', dice: 9, die: 'd6', damageType: 'fire', ability: 'dexterity', onSuccess: 'half' },
        });
        // Character level 5: two dice, d12s against a hurt target.
        expect(setSpell(toll, 'attack-1', 'custom_save').turn.attacks[0]).toMatchObject({
            save: { dice: 2, die: 'd12', damageType: 'necrotic', ability: 'wisdom', onSuccess: 'none' },
        });
        expect(setSpell(toll, 'attack-1', 'custom').turn.attacks[0]).toMatchObject({
            custom: { dice: 2, die: 'd12', damageType: 'necrotic', attackRolls: 1 },
            rollMode: 'normal',
        });
    });

    test('a catalog save is a spell that takes a whole action, and custom save edits leave it alone', () => {
        const flame = setSpell(addSpell(caster()), 'attack-1', 'sacred_flame');

        expect(turnResources(flame)).toEqual(turnResources(addSpell(caster())));
        expect(updateCustomSave(flame, 'attack-1', { dice: 9 })).toEqual(flame);
    });

    test('the target starts hurt', () => {
        expect(DEFAULT_SCENARIO.targetHurt).toBe(true);
    });
});
