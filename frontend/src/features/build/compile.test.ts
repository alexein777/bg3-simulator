import { describe, expect, test } from 'vitest';

import type { AttackStepRequest, DamageComponentRequest } from '../../api/types';
import {
    attackAbility,
    attackAbilityNote,
    attackRollsLabel,
    buildRequest,
    castSpellAttack,
    compileSaves,
    compileSpellSave,
    describeSaves,
    describeTargetHealth,
    spellSaveDc,
    stepMark,
    summarizeSaveStep,
    compileAttack,
    compileBuild,
    compileDefenses,
    compileSpellAttack,
    describeDefenses,
    isAttackStep,
    parseSeed,
    plannedAttackTitle,
    firstSneakAttackId,
    sneakAttackStatus,
    spellAttack,
    summarizeStep,
} from './compile';
import warlockFixture from './fixtures/agonising-warlock-5.request.json';
import fighterFixture from './fixtures/champion-fighter-4.request.json';
import fireballFixture from './fixtures/warlock-fireball.request.json';
import fixture from './fixtures/thief-rogue-4.request.json';
import {
    DEFAULT_RUN_SETTINGS,
    DEFAULT_SCENARIO,
    addAttack,
    addSpell,
    equipMainHand,
    fillTurn,
    setOffHand,
    setRollMode,
    setSpell,
    setSpellSlot,
    setSpellVariant,
    updateAbilities,
    updateCharacter,
    updateCustomSave,
    updateCustomSpell,
    updateFeats,
    updateTargetSave,
    updateMainHand,
    updateOffHandWeapon,
    updateSpellBonuses,
    updateTurn,
    updateWeaponBonuses,
    makesAttackRolls,
    type AttackRollBonus,
    type Build,
    type ExtraDamage,
    type Hand,
    type Mark,
    type OffHand,
    type Scenario,
    type SpellAttackCast,
    type WeaponAttack,
} from './model';
import { AGONISING_WARLOCK, CHAMPION_FIGHTER, THIEF_ROGUE } from './presets';
import {
    MAX_ATTACKS_PER_ACTION,
    MAX_BONUS_DICE,
    MAX_BONUS_FLAT,
    MAX_BONUS_ROWS,
    MAX_NAME_LENGTH,
    fullCasterMaxSlot,
    type BonusDie,
} from './rules';
import type { CustomSave, CustomSpell, SpellAttack, SpellId } from './spells';
import { weaponById } from './weapons';

const ROGUE = THIEF_ROGUE.build;
const FIGHTER = CHAMPION_FIGHTER.build;
const NO_ALLY: Scenario = { ...DEFAULT_SCENARIO, allyNextToTarget: false };

const DAGGER_OFF_HAND: OffHand = {
    kind: 'weapon',
    weapon: { weaponId: 'dagger', enchantment: 0, extraDamage: [] },
};

/** A plain level 4 fighter (STR 16, DEX 14) making one attack with the given hand. */
function soldier(
    weaponId: string,
    offHand: OffHand = { kind: 'empty' },
    hand: Hand = 'main',
): Build {
    const build = setOffHand(
        updateAbilities(
            updateCharacter(FIGHTER, {
                critThreshold: 20,
                fightingStyle: 'none',
                feats: { ...FIGHTER.character.feats, savageAttacker: false },
            }),
            { strength: 16, dexterity: 14 },
        ),
        offHand,
    );
    return {
        ...updateMainHand(equipMainHand(build, weaponId), { enchantment: 0 }),
        turn: { ...build.turn, attacks: [{ id: 'attack-1', kind: 'weapon', hand, rollMode: 'normal' }] },
    };
}

/** The compiled step of an attack (weapon or spell), which must make attack rolls. */
function step(build: Build, scenario: Scenario = DEFAULT_SCENARIO, index = 0): AttackStepRequest {
    const compiled = compileAttack(build, scenario, build.turn.attacks[index], index);
    if (!isAttackStep(compiled)) {
        throw new Error(`Step ${index} forces a save`);
    }
    return compiled;
}

function bonusTotal(s: AttackStepRequest): number {
    return s.attack.attack_bonus.components.reduce((sum, c) => sum + c.flat, 0);
}

function damageNamed(s: AttackStepRequest, name: string): DamageComponentRequest | undefined {
    return s.attack.damage.components.find((c) => c.source.name === name);
}

/** An attack roll bonus row: a flat amount, then dice, then an optional name. */
function toHit(flat: number, count = 0, die: BonusDie = 'd4', name = ''): AttackRollBonus {
    return { name, count, die, flat };
}

/** An extra damage row: its type, dice, flat amount and optional name. */
function extra(damageType: ExtraDamage['damageType'], count: number, die: BonusDie, flat = 0, name = ''): ExtraDamage {
    return { name, count, die, flat, damageType };
}

describe('the Thief Rogue example', () => {
    test('compiles to the shared request fixture the backend also tests', () => {
        expect(buildRequest(ROGUE, DEFAULT_SCENARIO, DEFAULT_RUN_SETTINGS)).toEqual(fixture);
    });

    test('the Champion Fighter example compiles to its shared fixture too', () => {
        expect(buildRequest(FIGHTER, DEFAULT_SCENARIO, DEFAULT_RUN_SETTINGS)).toEqual(fighterFixture);
    });

    test('summarizes like the old hand-built quickstart: +7 to hit, 1d4 + 5 and 1d4 + 1', () => {
        const [main, off] = compileBuild(ROGUE, DEFAULT_SCENARIO).plan.steps.filter(isAttackStep).map(summarizeStep);
        expect(main).toEqual({
            toHit: '+7',
            damage: '1d4 + 5 piercing',
            critRange: null,
            sneakAttack: '2d6',
            diceModifiers: [],
            attackRolls: 1,
        });
        expect(off.damage).toBe('1d4 + 1 piercing');
    });
});

describe('attack ability', () => {
    test('finesse uses the higher of STR and DEX, ranged uses DEX, others STR', () => {
        const strong = updateAbilities(FIGHTER, { strength: 18, dexterity: 12 }).character;
        const nimble = updateAbilities(FIGHTER, { strength: 8, dexterity: 16 }).character;

        expect(attackAbility(strong, weaponById('rapier'))).toBe('strength');
        expect(attackAbility(nimble, weaponById('rapier'))).toBe('dexterity');
        expect(attackAbility(strong, weaponById('longbow'))).toBe('dexterity');
        expect(attackAbility(nimble, weaponById('mace'))).toBe('strength');
    });

    test('adds the modifier and proficiency to hit, and the modifier to damage', () => {
        const s = step(soldier('mace'));
        expect(s.attack.attack_bonus.components).toEqual([
            { source: { kind: 'attribute', name: 'Strength' }, flat: 3, pool_label: null },
            { source: { kind: 'proficiency', name: 'Proficiency' }, flat: 2, pool_label: null },
        ]);
        expect(summarizeStep(s).damage).toBe('1d6 + 3 bludgeoning');
    });

    test('a negative modifier lowers hit and damage without its own damage component', () => {
        const weak = updateAbilities(soldier('mace'), { strength: 8 });
        const s = step(weak);
        expect(bonusTotal(s)).toBe(1);
        expect(s.attack.damage.components).toHaveLength(1);
        expect(s.attack.damage.components[0]).toMatchObject({ pool_label: '1d6', flat_bonus: -1 });
        expect(summarizeStep(s).damage).toBe('1d6 − 1 bludgeoning');
    });

    test('Constitution, Intelligence, Wisdom and Charisma leave weapon attacks unchanged', () => {
        const scholar = updateAbilities(ROGUE, {
            constitution: 30,
            intelligence: 30,
            wisdom: 8,
            charisma: 30,
        });
        expect(buildRequest(scholar, DEFAULT_SCENARIO, DEFAULT_RUN_SETTINGS)).toEqual(fixture);
    });

    test('the attack note names the ability each equipped weapon uses', () => {
        expect(attackAbilityNote(ROGUE)).toBe('Your weapon attacks use Dexterity.');
        expect(attackAbilityNote(FIGHTER)).toBe('Your weapon attacks use Strength.');
        const mixed = setOffHand(soldier('mace'), {
            kind: 'weapon',
            weapon: { weaponId: 'hand_crossbow', enchantment: 0, extraDamage: [] },
        });
        expect(attackAbilityNote(mixed)).toBe(
            'Mace attacks use Strength; Hand Crossbow attacks use Dexterity.',
        );
    });

    test('a zero modifier adds no component', () => {
        const average = updateAbilities(soldier('mace'), { strength: 10 });
        expect(step(average).attack.attack_bonus.components).toHaveLength(1);
    });
});

describe('enchantment, grip and the off hand', () => {
    test('enchantment adds to hit and damage', () => {
        const s = step(updateMainHand(soldier('mace'), { enchantment: 2 }));
        expect(bonusTotal(s)).toBe(7);
        expect(damageNamed(s, 'Weapon enchantment')?.flat_bonus).toBe(2);
        expect(s.name).toBe('1. Main hand: Mace +2');
    });

    test('a versatile weapon uses its two-handed dice only with an empty off hand', () => {
        expect(summarizeStep(step(soldier('longsword'))).damage).toBe('1d10 + 3 slashing');
        expect(summarizeStep(step(soldier('longsword', { kind: 'shield' }))).damage).toBe(
            '1d8 + 3 slashing',
        );
    });

    test('off-hand attacks cost a bonus action and add no ability modifier', () => {
        const s = step(soldier('shortsword', DAGGER_OFF_HAND, 'off'));
        expect(s.cost).toEqual({ kind: 'bonus_action', amount: 1 });
        expect(s.name).toBe('1. Off hand: Dagger');
        expect(s.attack.damage.components).toEqual([
            {
                source: { kind: 'weapon', name: 'Dagger (off hand)' },
                flat_bonus: 0,
                pool_label: '1d4',
                damage_type: 'piercing',
                dice_modifiers: [],
            },
        ]);
    });

    test('off-hand attack rolls add the ability modifier and full proficiency', () => {
        const s = step(soldier('shortsword', DAGGER_OFF_HAND, 'off'));
        expect(s.attack.attack_bonus.components).toEqual([
            { source: { kind: 'attribute', name: 'Strength' }, flat: 3, pool_label: null },
            { source: { kind: 'proficiency', name: 'Proficiency' }, flat: 2, pool_label: null },
        ]);
    });

    test('off-hand damage ignores a negative modifier too; the attack roll keeps it', () => {
        const clumsy = updateAbilities(soldier('shortsword', DAGGER_OFF_HAND, 'off'), {
            strength: 8,
            dexterity: 8,
        });
        const s = step(clumsy);
        expect(bonusTotal(s)).toBe(1);
        expect(summarizeStep(s).damage).toBe('1d4 piercing');
    });

    test('Two-Weapon Fighting adds the modifier to off-hand damage', () => {
        const build = updateCharacter(soldier('shortsword', DAGGER_OFF_HAND, 'off'), {
            fightingStyle: 'two_weapon_fighting',
        });
        // Finesse dagger: STR 16 beats DEX 14, so +3.
        expect(summarizeStep(step(build)).damage).toBe('1d4 + 3 piercing');
    });

    test('an off-hand attack without an off-hand weapon cannot compile', () => {
        expect(() => step(soldier('mace', { kind: 'shield' }, 'off'))).toThrow(
            'Attack attack-1 has no weapon in its hand',
        );
    });
});

describe('fighting styles', () => {
    const style = (build: Build, fightingStyle: Build['character']['fightingStyle']) =>
        updateCharacter(build, { fightingStyle });

    test('Archery adds +2 to hit with ranged weapons only', () => {
        expect(bonusTotal(step(style(soldier('longbow'), 'archery')))).toBe(6);
        expect(bonusTotal(step(style(soldier('mace'), 'archery')))).toBe(5);
    });

    test('Duelling adds +2 damage with a one-handed melee weapon and no other weapon', () => {
        const duel = (build: Build) => damageNamed(step(style(build, 'dueling')), 'Duelling');

        expect(duel(soldier('rapier', { kind: 'shield' }))?.flat_bonus).toBe(2);
        expect(duel(soldier('longsword'))?.flat_bonus).toBe(2);
        expect(duel(soldier('rapier', DAGGER_OFF_HAND))).toBeUndefined();
        expect(duel(soldier('greatsword'))).toBeUndefined();
        expect(duel(soldier('hand_crossbow'))).toBeUndefined();
        expect(duel(soldier('shortsword', DAGGER_OFF_HAND, 'off'))).toBeUndefined();
    });

    test('Great Weapon Fighting rerolls dice of two-handed melee grips only', () => {
        const gwf = (build: Build) =>
            step(style(build, 'great_weapon_fighting')).attack.damage.components[0].dice_modifiers;

        expect(gwf(soldier('greataxe'))).toEqual(['great_weapon_fighting']);
        expect(gwf(soldier('longsword'))).toEqual(['great_weapon_fighting']);
        expect(gwf(soldier('longsword', { kind: 'shield' }))).toEqual([]);
        expect(gwf(soldier('longbow'))).toEqual([]);
    });
});

describe('feats', () => {
    test('Savage Attacker covers every damage die of melee attacks, after GWF', () => {
        const build = updateMainHand(FIGHTER, {
            extraDamage: [extra('fire', 1, 'd4')],
        });
        const s = step(build);
        const diced = s.attack.damage.components.filter((c) => c.pool_label !== null);

        expect(diced.map((c) => c.dice_modifiers)).toEqual([
            ['great_weapon_fighting', 'savage_attacker'],
            ['great_weapon_fighting', 'savage_attacker'],
        ]);
        expect(summarizeStep(s).damage).toBe('1d12 + 6 slashing + 1d4 fire');

        const ranged = updateFeats(soldier('longbow'), { savageAttacker: true });
        expect(step(ranged).attack.damage.components[0].dice_modifiers).toEqual([]);
    });

    test('Great Weapon Master All In: -5 to hit, +10 damage with two-handed melee grips', () => {
        const gwm = (build: Build) => step(updateFeats(build, { greatWeaponMaster: true }));

        const s = gwm(soldier('greatsword'));
        expect(bonusTotal(s)).toBe(0);
        expect(damageNamed(s, 'Great Weapon Master')?.flat_bonus).toBe(10);
        expect(bonusTotal(gwm(soldier('longsword')))).toBe(0);
        expect(bonusTotal(gwm(soldier('longsword', { kind: 'shield' })))).toBe(5);
        expect(bonusTotal(gwm(soldier('longbow')))).toBe(4);
    });

    test('Sharpshooter All In: -5 to hit, +10 damage with ranged weapons', () => {
        const ss = (build: Build) => step(updateFeats(build, { sharpshooter: true }));

        const s = ss(soldier('longbow'));
        expect(bonusTotal(s)).toBe(-1);
        expect(damageNamed(s, 'Sharpshooter')?.flat_bonus).toBe(10);
        expect(bonusTotal(ss(soldier('mace')))).toBe(5);
    });
});

describe('roll settings', () => {
    test('Bless adds 1d4 to hit', () => {
        const s = step(updateTurn(soldier('mace'), { blessed: true }));
        const components = s.attack.attack_bonus.components;
        expect(components[components.length - 1]).toEqual({
            source: { kind: 'spell', name: 'Bless' },
            flat: 0,
            pool_label: '1d4',
        });
        expect(summarizeStep(s).toHit).toBe('+5 + 1d4');
    });

    test('roll mode, Halfling Luck and the crit threshold reach the attack', () => {
        const build = setRollMode(
            updateCharacter(soldier('mace'), { halflingLuck: true, critThreshold: 19 }),
            'attack-1',
            'advantage',
        );
        const s = step(build);
        expect(s.attack.spec).toEqual({ mode: 'advantage', halfling_luck: true });
        expect(s.attack.crit_min).toBe(19);
        expect(summarizeStep(s).critRange).toBe('19–20');
    });
});

describe('Sneak Attack', () => {
    const attack = ROGUE.turn.attacks[0] as WeaponAttack;
    const dagger = weaponById('dagger');

    test('needs the feature, a finesse or ranged weapon, and no disadvantage', () => {
        expect(sneakAttackStatus(FIGHTER, DEFAULT_SCENARIO, attack, dagger)).toBe('no_sneak_attack');
        expect(sneakAttackStatus(ROGUE, DEFAULT_SCENARIO, attack, weaponById('mace'))).toBe('weapon');
        expect(sneakAttackStatus(ROGUE, DEFAULT_SCENARIO, attack, weaponById('shortbow'))).toBe(
            'eligible',
        );
        expect(
            sneakAttackStatus(ROGUE, DEFAULT_SCENARIO, { ...attack, rollMode: 'disadvantage' }, dagger),
        ).toBe('disadvantage');
    });

    test('needs advantage when no ally is next to the target', () => {
        expect(sneakAttackStatus(ROGUE, NO_ALLY, attack, dagger)).toBe('needs_advantage_or_ally');
        expect(sneakAttackStatus(ROGUE, NO_ALLY, { ...attack, rollMode: 'advantage' }, dagger)).toBe(
            'eligible',
        );
        expect(step(ROGUE, NO_ALLY).attack.once_per_turn_damage).toEqual([]);
    });

    test('uses the main-hand damage type on off-hand attacks too', () => {
        const build = setOffHand(ROGUE, {
            kind: 'weapon',
            weapon: { weaponId: 'scimitar', enchantment: 0, extraDamage: [] },
        });
        const offHand = step(build, DEFAULT_SCENARIO, 1);
        expect(offHand.attack.damage.components[0].damage_type).toBe('slashing');
        expect(offHand.attack.once_per_turn_damage[0]).toMatchObject({
            source: { kind: 'class_feature', name: 'Sneak Attack' },
            pool_label: '2d6',
            damage_type: 'piercing',
        });
    });

    test('the first eligible attack gets it on a hit; later ones only if it is unused', () => {
        expect(firstSneakAttackId(ROGUE, DEFAULT_SCENARIO)).toBe('attack-1');

        const disadvantaged = setRollMode(ROGUE, 'attack-1', 'disadvantage');
        expect(firstSneakAttackId(disadvantaged, DEFAULT_SCENARIO)).toBe('attack-2');

        expect(firstSneakAttackId(ROGUE, NO_ALLY)).toBeNull();
        expect(firstSneakAttackId(FIGHTER, DEFAULT_SCENARIO)).toBeNull();
    });

    test('scales with the chosen dice', () => {
        const build = updateCharacter(ROGUE, { sneakAttackDice: 6 });
        expect(summarizeStep(step(build)).sneakAttack).toBe('6d6');
    });
});

describe('budget', () => {
    test('Extra Attack and Action Surge become actions; Fast Hands a bonus action', () => {
        const build = updateTurn(updateCharacter(ROGUE, { attacksPerAction: 3 }), {
            actionSurge: true,
        });
        expect(compileBuild(build, DEFAULT_SCENARIO).budget_spec).toEqual({
            actions: 6,
            bonus_actions: 2,
        });
        expect(compileBuild(FIGHTER, DEFAULT_SCENARIO).budget_spec).toEqual({
            actions: 1,
            bonus_actions: 1,
        });
    });
});

describe('target defenses', () => {
    const scenario = (defenses: Scenario['defenses']): Scenario => ({ ...DEFAULT_SCENARIO, defenses });

    test('compile into the three lists in a fixed type order, whatever the row order', () => {
        const defenses: Scenario['defenses'] = [
            { damageType: 'fire', defense: 'vulnerable' },
            { damageType: 'poison', defense: 'immune' },
            { damageType: 'piercing', defense: 'resistant' },
            { damageType: 'slashing', defense: 'resistant' },
        ];

        const request = buildRequest(ROGUE, scenario(defenses), DEFAULT_RUN_SETTINGS).target_defenses;

        expect(request).toEqual({
            resistances: ['slashing', 'piercing'],
            vulnerabilities: ['fire'],
            immunities: ['poison'],
        });
        expect(compileDefenses([...defenses].reverse())).toEqual(request);
        expect(buildRequest(ROGUE, DEFAULT_SCENARIO, DEFAULT_RUN_SETTINGS).target_defenses).toEqual({
            resistances: [],
            vulnerabilities: [],
            immunities: [],
        });
    });

    test('are described in words, or not at all when there are none', () => {
        expect(
            describeDefenses({
                resistances: ['slashing', 'piercing', 'bludgeoning'],
                vulnerabilities: ['fire'],
                immunities: ['poison', 'psychic'],
            }),
        ).toBe(
            'resists slashing, piercing and bludgeoning; vulnerable to fire; immune to poison and psychic',
        );
        expect(describeDefenses({ resistances: [], vulnerabilities: ['cold'], immunities: [] })).toBe(
            'vulnerable to cold',
        );
        expect(describeDefenses(compileDefenses([]))).toBeNull();
    });
});

describe('cantrips', () => {
    const WARLOCK = AGONISING_WARLOCK.build;

    /** A level 4 fighter (INT 16) whose turn is one cast of `spellId`. */
    function caster(spellId: SpellId, changes: Parameters<typeof updateCharacter>[1] = {}): Build {
        const base = updateCharacter(updateAbilities(FIGHTER, { intelligence: 16 }), {
            spellcastingAbility: 'intelligence',
            ...changes,
        });
        const build = addSpell({ ...base, turn: { ...base.turn, attacks: [] } });
        return setSpell(build, 'attack-1', spellId);
    }

    test('the Agonising Warlock example compiles to the shared fixture the backend also tests', () => {
        expect(buildRequest(WARLOCK, DEFAULT_SCENARIO, DEFAULT_RUN_SETTINGS)).toEqual(warlockFixture);
    });

    test('a spell attack is d20 + spellcasting modifier + proficiency, and nothing from weapons', () => {
        // The Champion has GWF, Savage Attacker and a +1 greataxe; none apply to spells.
        const s = step(caster('fire_bolt', { critThreshold: 20 }));

        expect(s.attack.attack_bonus.components).toEqual([
            { source: { kind: 'attribute', name: 'Intelligence' }, flat: 3, pool_label: null },
            { source: { kind: 'proficiency', name: 'Proficiency' }, flat: 2, pool_label: null },
        ]);
        expect(s.attack.damage.components).toEqual([
            {
                source: { kind: 'spell', name: 'Fire Bolt' },
                flat_bonus: 0,
                pool_label: '1d10',
                damage_type: 'fire',
                dice_modifiers: [],
            },
        ]);
        expect(s.attack.once_per_turn_damage).toEqual([]);
        expect(s.cost).toEqual({ kind: 'action', amount: 1 });
        expect(s.attack_count).toBeUndefined();
        expect(s.name).toBe('1. Fire Bolt');
    });

    test('feats and styles meant for weapons leave spells alone', () => {
        const all = caster('thorn_whip', {
            fightingStyle: 'archery',
            feats: {
                savageAttacker: true,
                greatWeaponMaster: true,
                sharpshooter: true,
                dualWielder: true,
                spellSniper: false,
            },
        });

        expect(step(all)).toEqual(step(caster('thorn_whip')));
    });

    test('the spellcasting ability decides the modifier; zero adds no component', () => {
        const wisdom = (score: number) =>
            step(caster('ray_of_frost', { spellcastingAbility: 'wisdom', abilities: { ...FIGHTER.character.abilities, wisdom: score } }));

        expect(bonusTotal(wisdom(18))).toBe(4 + 2);
        expect(wisdom(10).attack.attack_bonus.components.map((c) => c.source.name)).toEqual(['Proficiency']);
        expect(bonusTotal(wisdom(8))).toBe(-1 + 2);
        expect(spellAttack(updateCharacter(FIGHTER, { spellcastingAbility: 'charisma' }))).toEqual({
            modifier: 0,
            gear: 0,
            bonus: 2,
        });
    });

    test.each([
        ['fire_bolt', 4, '1d10', undefined],
        ['fire_bolt', 5, '2d10', undefined],
        ['shocking_grasp', 10, '3d8', undefined],
        ['eldritch_blast', 4, '1d10', undefined],
        ['eldritch_blast', 5, '1d10', 2],
        ['eldritch_blast', 12, '1d10', 3],
    ] as const)('%s at character level %i rolls %s, %s attack rolls', (spellId, level, dice, count) => {
        const s = step(caster(spellId, { level }));

        expect(s.attack.damage.components[0].pool_label).toBe(dice);
        expect(s.attack_count).toBe(count);
    });

    test('Agonising Blast adds a positive Charisma modifier to Eldritch Blast only', () => {
        const charisma = (score: number, spellId: SpellId = 'eldritch_blast') =>
            step(
                caster(spellId, {
                    agonisingBlast: true,
                    abilities: { ...FIGHTER.character.abilities, intelligence: 16, charisma: score },
                }),
            );

        expect(damageNamed(charisma(16), 'Agonising Blast')).toEqual({
            source: { kind: 'class_feature', name: 'Agonising Blast' },
            flat_bonus: 3,
            pool_label: null,
            damage_type: 'force',
            dice_modifiers: [],
        });
        // It uses Charisma even when spells are cast with Intelligence.
        expect(bonusTotal(charisma(16))).toBe(3 + 2);
        expect(damageNamed(charisma(10), 'Agonising Blast')).toBeUndefined();
        expect(damageNamed(charisma(8), 'Agonising Blast')).toBeUndefined();
        expect(damageNamed(charisma(16, 'fire_bolt'), 'Agonising Blast')).toBeUndefined();
        expect(damageNamed(step(caster('eldritch_blast')), 'Agonising Blast')).toBeUndefined();
    });

    test('Improved Critical Hit applies to spells, and Spell Sniper lowers only spells by one more', () => {
        const sniper = (critThreshold: number, spellSniper: boolean) =>
            caster('eldritch_blast', {
                critThreshold,
                feats: { ...FIGHTER.character.feats, spellSniper },
            });

        expect(step(sniper(20, false)).attack.crit_min).toBe(20);
        expect(step(sniper(19, false)).attack.crit_min).toBe(19);
        expect(step(sniper(20, true)).attack.crit_min).toBe(19);
        expect(step(sniper(18, true)).attack.crit_min).toBe(17);
        // At the UI's lowest threshold, Spell Sniper still lowers spells by one.
        expect(step(sniper(10, true)).attack.crit_min).toBe(9);
        // A weapon attack by the same character ignores Spell Sniper.
        const mixed = addAttack(updateTurn(sniper(19, true), { actionSurge: true }), 'main');
        expect(step(mixed, DEFAULT_SCENARIO, 1).attack.crit_min).toBe(19);
    });

    test('Bless, Halfling Luck and the roll mode reach the spell attack', () => {
        const build = setRollMode(
            updateTurn(caster('bone_chill', { halflingLuck: true }), { blessed: true }),
            'attack-1',
            'advantage',
        );

        const s = step(build);

        const components = s.attack.attack_bonus.components;
        expect(components[components.length - 1]).toEqual({
            source: { kind: 'spell', name: 'Bless' },
            flat: 0,
            pool_label: '1d4',
        });
        expect(s.attack.spec).toEqual({ mode: 'advantage', halfling_luck: true });
    });

    test('a spell costs a whole action, in the attack-sized actions of the budget', () => {
        // Extra Attack and Action Surge: an Attack action (one attack so far) and a cantrip.
        const fighter = updateTurn(updateCharacter(FIGHTER, { attacksPerAction: 2 }), {
            actionSurge: true,
        });
        const build = addSpell(addAttack({ ...fighter, turn: { ...fighter.turn, attacks: [] } }, 'main'));
        const compiled = compileBuild(build, DEFAULT_SCENARIO);

        expect(compiled.plan.steps.map((s) => s.cost)).toEqual([
            { kind: 'action', amount: 1 },
            { kind: 'action', amount: 2 },
        ]);
        expect(compiled.budget_spec).toEqual({ actions: 4, bonus_actions: 1 });
    });

    test('spells never carry Sneak Attack, and are skipped when finding the first eligible attack', () => {
        const rogue = addSpell(updateTurn(ROGUE, { actionSurge: true }));
        const cast = rogue.turn.attacks[3];
        const reordered = { ...rogue, turn: { ...rogue.turn, attacks: [cast, ...rogue.turn.attacks.slice(0, 3)] } };

        expect(step(reordered).attack.once_per_turn_damage).toEqual([]);
        expect(firstSneakAttackId(reordered, DEFAULT_SCENARIO)).toBe('attack-1');
    });

    test('any spell attack compiles from its numbers alone, with no catalog entry', () => {
        // Not a BG3 spell: a radiant attack with three rolls of 2d6 each.
        const lance: SpellAttack = {
            name: 'Test Lance',
            damageType: 'radiant',
            dice: 2,
            die: 'd6',
            attackRolls: 3,
            agonisingBlast: true,
        };

        const s = compileSpellAttack(WARLOCK, lance, 'advantage', 2);

        expect(s).toEqual({
            name: '3. Test Lance',
            cost: { kind: 'action', amount: 1 },
            attack: {
                name: '3. Test Lance',
                attack_bonus: {
                    components: [
                        { source: { kind: 'attribute', name: 'Charisma' }, flat: 4, pool_label: null },
                        { source: { kind: 'proficiency', name: 'Proficiency' }, flat: 3, pool_label: null },
                    ],
                },
                damage: {
                    components: [
                        {
                            source: { kind: 'spell', name: 'Test Lance' },
                            flat_bonus: 0,
                            pool_label: '2d6',
                            damage_type: 'radiant',
                            dice_modifiers: [],
                        },
                        {
                            source: { kind: 'class_feature', name: 'Agonising Blast' },
                            flat_bonus: 4,
                            pool_label: null,
                            damage_type: 'radiant',
                            dice_modifiers: [],
                        },
                    ],
                },
                spec: { mode: 'advantage', halfling_luck: false },
                crit_min: 20,
                once_per_turn_damage: [],
            },
            attack_count: 3,
        });
        // Agonising Blast follows the spell's flag, whatever the spell is called.
        const unflagged = compileSpellAttack(WARLOCK, { ...lance, agonisingBlast: false }, 'normal', 0);
        expect(damageNamed(unflagged, 'Agonising Blast')).toBeUndefined();
        expect(compileSpellAttack(WARLOCK, { ...lance, attackRolls: 1 }, 'normal', 0).attack_count).toBeUndefined();
    });

    test('summaries, titles and labels read the spell back', () => {
        const s = step(WARLOCK);
        const cast = WARLOCK.turn.attacks[0];

        expect(summarizeStep(s)).toEqual({
            toHit: '+7',
            damage: '1d10 + 4 force',
            critRange: null,
            sneakAttack: null,
            diceModifiers: [],
            attackRolls: 2,
        });
        if (!makesAttackRolls(cast)) {
            throw new Error('The Warlock casts Eldritch Blast');
        }
        expect(plannedAttackTitle(WARLOCK, cast)).toBe('Eldritch Blast');
        expect(attackRollsLabel(cast, 2)).toBe('2 beams, each rolls to hit');
        expect(attackRollsLabel(cast, 1)).toBeNull();
        expect(plannedAttackTitle(ROGUE, ROGUE.turn.attacks[1])).toBe('Off hand: Dagger +1');
        expect(attackRollsLabel(ROGUE.turn.attacks[0] as WeaponAttack, 3)).toBe('3 attack rolls, each rolls to hit');
    });
});

describe('custom spell attacks', () => {
    const WARLOCK = AGONISING_WARLOCK.build;
    const CUSTOM: CustomSpell = { name: 'Witch Bolt', dice: 2, die: 'd12', damageType: 'lightning', attackRolls: 3 };

    /** The Warlock (CHA 18, Agonising Blast on) casting `custom` at `level`. */
    function custom(level = 5, changes: Partial<CustomSpell> = {}): Build {
        const build = setSpell(updateCharacter(WARLOCK, { level }), 'attack-1', 'custom');
        return updateCustomSpell(build, 'attack-1', { ...CUSTOM, ...changes });
    }

    test.each([1, 5, 12])('rolls exactly its numbers at level %i, and never takes Agonising Blast', (level) => {
        const s = step(custom(level));

        expect(s.attack.damage.components).toEqual([
            {
                source: { kind: 'spell', name: 'Witch Bolt' },
                flat_bonus: 0,
                pool_label: '2d12',
                damage_type: 'lightning',
                dice_modifiers: [],
            },
        ]);
        expect(s.attack_count).toBe(3);
        expect(s.cost).toEqual({ kind: 'action', amount: 1 });
        expect(s.name).toBe('1. Witch Bolt');
    });

    test('the spell attack roll, crits and Bless are the same as for catalog spells', () => {
        const blessed = (build: Build) => updateTurn(build, { blessed: true });
        const catalog = step(blessed(WARLOCK));
        const typed = step(blessed(custom()));

        expect(typed.attack.attack_bonus).toEqual(catalog.attack.attack_bonus);
        expect(typed.attack.crit_min).toBe(catalog.attack.crit_min);
        expect(typed.attack.spec).toEqual(catalog.attack.spec);
    });

    test('a blank name compiles as "Custom spell"; names are trimmed', () => {
        expect(step(custom(5, { name: '   ' })).name).toBe('1. Custom spell');
        expect(step(custom(5, { name: ' Lance ' })).attack.damage.components[0].source.name).toBe('Lance');
        const blank = custom(5, { name: '' });
        expect(castSpellAttack(blank, blank.turn.attacks[0] as SpellAttackCast)).toEqual({
            name: 'Custom spell',
            dice: 2,
            die: 'd12',
            damageType: 'lightning',
            attackRolls: 3,
            agonisingBlast: false,
        });
    });

    test('titles and labels read the custom spell back', () => {
        const build = custom();
        const cast = build.turn.attacks[0] as SpellAttackCast;

        expect(plannedAttackTitle(build, cast)).toBe('Witch Bolt');
        expect(attackRollsLabel(cast, 3)).toBe('3 attack rolls, each rolls to hit');
        expect(summarizeStep(step(build))).toMatchObject({ toHit: '+7', damage: '2d12 lightning', attackRolls: 3 });
    });
});

describe('custom saving-throw spells', () => {
    const WARLOCK = AGONISING_WARLOCK.build;
    const FIREBALL: CustomSave = {
        name: 'Fireball',
        dice: 8,
        die: 'd6',
        damageType: 'fire',
        ability: 'dexterity',
        onSuccess: 'half',
    };

    /** The Warlock with Action Surge: Eldritch Blast, then `save`. */
    function withSave(build: Build = WARLOCK, save: Partial<CustomSave> = {}): Build {
        const cast = setSpell(addSpell(updateTurn(build, { actionSurge: true })), 'attack-2', 'custom_save');
        return updateCustomSave(cast, 'attack-2', { ...FIREBALL, ...save });
    }

    function saveStep(build: Build) {
        const compiled = compileAttack(build, DEFAULT_SCENARIO, build.turn.attacks[1], 1);
        if (isAttackStep(compiled)) {
            throw new Error('Expected a save step');
        }
        return compiled;
    }

    test('the spell save DC is 8 + proficiency + the spellcasting modifier', () => {
        expect(spellSaveDc(WARLOCK)).toBe(8 + 3 + 4);
        // The Champion: INT 8 at level 4.
        expect(spellSaveDc(FIGHTER)).toBe(8 + 2 - 1);
        const wise = updateCharacter(updateAbilities(FIGHTER, { wisdom: 8 }), {
            spellcastingAbility: 'wisdom',
            level: 9,
        });
        expect(spellSaveDc(wise)).toBe(8 + 4 - 1);
    });

    test('the Warlock and Fireball compile to the shared fixture the backend also tests', () => {
        const scenario = updateTargetSave(DEFAULT_SCENARIO, 'dexterity', 2);

        expect(buildRequest(withSave(), scenario, DEFAULT_RUN_SETTINGS)).toEqual(fireballFixture);
    });

    test('a save step is the DC, the ability, the damage and what a success does: nothing of yours adds to it', () => {
        // Bless, Agonising Blast, Spell Sniper and a crit range are for attack rolls.
        const busy = updateTurn(
            updateCharacter(WARLOCK, {
                critThreshold: 19,
                feats: { ...WARLOCK.character.feats, spellSniper: true },
            }),
            { blessed: true },
        );

        expect(saveStep(withSave(busy, { onSuccess: 'none', ability: 'wisdom' }))).toEqual({
            name: '2. Fireball',
            cost: { kind: 'action', amount: 1 },
            save: {
                name: '2. Fireball',
                dc: 15,
                ability: 'wisdom',
                damage: {
                    components: [
                        {
                            source: { kind: 'spell', name: 'Fireball' },
                            flat_bonus: 0,
                            pool_label: '8d6',
                            damage_type: 'fire',
                            dice_modifiers: [],
                        },
                    ],
                },
                on_success: 'none',
                spec: { mode: 'normal', halfling_luck: false },
            },
        });
    });

    test('a save takes a whole action in attack-sized units, and its blank name falls back', () => {
        const fighter = updateCharacter(updateTurn(FIGHTER, { actionSurge: true }), { attacksPerAction: 2 });
        const build = setSpell(addSpell(fighter), 'attack-2', 'custom_save');

        expect(saveStep(build).cost).toEqual({ kind: 'action', amount: 2 });
        expect(saveStep(withSave(WARLOCK, { name: ' ' })).name).toBe('2. Custom save spell');
        expect(compileSpellSave(WARLOCK, { ...FIREBALL, name: 'Lance' }, 4).name).toBe('5. Lance');
    });

    test('summaries and titles read the save back', () => {
        const build = withSave(WARLOCK, { name: 'Fireball', dice: 3, die: 'd8', damageType: 'cold' });

        expect(summarizeSaveStep(saveStep(build))).toEqual({
            dc: 15,
            ability: 'Dexterity',
            damage: '3d8 cold',
            onSuccess: 'half',
        });
        expect(plannedAttackTitle(build, build.turn.attacks[1])).toBe('Fireball');
        expect(plannedAttackTitle(withSave(WARLOCK, { name: '' }), withSave(WARLOCK, { name: '' }).turn.attacks[1])).toBe(
            'Custom save spell',
        );
    });

    test("the target's save bonuses go in every request, and are described when not +0", () => {
        const scenario = updateTargetSave(updateTargetSave(DEFAULT_SCENARIO, 'wisdom', -1), 'dexterity', 3);

        expect(buildRequest(ROGUE, scenario, DEFAULT_RUN_SETTINGS).target_saves).toEqual(compileSaves(scenario.saves));
        expect(compileSaves(scenario.saves)).toEqual({
            strength: 0,
            dexterity: 3,
            constitution: 0,
            intelligence: 0,
            wisdom: -1,
            charisma: 0,
        });
        expect(describeSaves(compileSaves(scenario.saves))).toBe('saves DEX +3, WIS −1');
        expect(describeSaves(compileSaves(DEFAULT_SCENARIO.saves))).toBeNull();
    });
});

describe('leveled spells', () => {
    const WARLOCK = AGONISING_WARLOCK.build;

    /** The Warlock's one cast as `spellId`. */
    const cast = (spellId: SpellId) => setSpell(WARLOCK, 'attack-1', spellId);

    test('an upcast Scorching Ray is one step with a ray per slot above 2nd', () => {
        const s = step(setSpellSlot(cast('scorching_ray'), 'attack-1', 4));

        expect(s).toEqual({
            name: '1. Scorching Ray',
            cost: { kind: 'action', amount: 1 },
            attack: {
                name: '1. Scorching Ray',
                attack_bonus: {
                    components: [
                        { source: { kind: 'attribute', name: 'Charisma' }, flat: 4, pool_label: null },
                        { source: { kind: 'proficiency', name: 'Proficiency' }, flat: 3, pool_label: null },
                    ],
                },
                damage: {
                    components: [
                        {
                            source: { kind: 'spell', name: 'Scorching Ray' },
                            flat_bonus: 0,
                            pool_label: '2d6',
                            damage_type: 'fire',
                            dice_modifiers: [],
                        },
                    ],
                },
                spec: { mode: 'normal', halfling_luck: false },
                crit_min: 20,
                once_per_turn_damage: [],
            },
            attack_count: 5,
        });
        expect(attackRollsLabel(setSpellSlot(cast('scorching_ray'), 'attack-1', 4).turn.attacks[0] as SpellAttackCast, 5)).toBe(
            '5 rays, each rolls to hit',
        );
    });

    test('upcasting adds a die per slot, and Chromatic Orb deals its chosen type', () => {
        const pool = (build: Build) => step(build).attack.damage.components[0];

        expect(pool(cast('inflict_wounds'))).toMatchObject({ pool_label: '3d10', damage_type: 'necrotic' });
        expect(pool(setSpellSlot(cast('inflict_wounds'), 'attack-1', 3))).toMatchObject({ pool_label: '5d10' });
        expect(pool(setSpellSlot(cast('guiding_bolt'), 'attack-1', 2))).toMatchObject({
            pool_label: '5d6',
            damage_type: 'radiant',
        });
        expect(pool(cast('chromatic_orb'))).toMatchObject({ pool_label: '3d8', damage_type: 'thunder' });
        const fire = setSpellVariant(cast('chromatic_orb'), 'attack-1', 'fire');
        expect(pool(setSpellSlot(fire, 'attack-1', 2))).toMatchObject({ pool_label: '3d8', damage_type: 'fire' });
    });

    test('leveled spells get no Agonising Blast, and Spell Sniper and the roll mode apply as to cantrips', () => {
        const sniper = setRollMode(
            updateFeats(cast('guiding_bolt'), { spellSniper: true }),
            'attack-1',
            'advantage',
        );

        expect(damageNamed(step(sniper), 'Agonising Blast')).toBeUndefined();
        expect(step(sniper).attack.crit_min).toBe(19);
        expect(step(sniper).attack.spec.mode).toBe('advantage');
        expect(plannedAttackTitle(sniper, sniper.turn.attacks[0])).toBe('Guiding Bolt');
    });

    test("a full caster's highest slot is level ceil(level / 2), up to 6", () => {
        expect([1, 2, 3, 4, 5, 8, 9, 10, 11, 12].map(fullCasterMaxSlot)).toEqual([1, 1, 2, 2, 3, 4, 5, 5, 6, 6]);
    });
});

describe('save spells from the catalog', () => {
    const WARLOCK = AGONISING_WARLOCK.build;
    const cast = (spellId: SpellId) => setSpell(WARLOCK, 'attack-1', spellId);

    function saveStepOf(build: Build, scenario: Scenario = DEFAULT_SCENARIO) {
        const compiled = compileAttack(build, scenario, build.turn.attacks[0], 0);
        if (isAttackStep(compiled)) {
            throw new Error('Expected a save step');
        }
        return compiled;
    }

    test('an upcast Fireball is a DEX save against the spell save DC, halved on a success', () => {
        expect(saveStepOf(setSpellSlot(cast('fireball'), 'attack-1', 5))).toEqual({
            name: '1. Fireball',
            cost: { kind: 'action', amount: 1 },
            save: {
                name: '1. Fireball',
                dc: 15,
                ability: 'dexterity',
                damage: {
                    components: [
                        {
                            source: { kind: 'spell', name: 'Fireball' },
                            flat_bonus: 0,
                            pool_label: '10d6',
                            damage_type: 'fire',
                            dice_modifiers: [],
                        },
                    ],
                },
                on_success: 'half',
                spec: { mode: 'normal', halfling_luck: false },
            },
        });
    });

    test("Toll the Dead's dice follow the target's health; Sacred Flame's don't", () => {
        const fresh = { ...DEFAULT_SCENARIO, targetHurt: false };
        const pool = (build: Build, scenario?: Scenario) => saveStepOf(build, scenario).save.damage.components[0].pool_label;

        expect(pool(cast('toll_the_dead'))).toBe('2d12');
        expect(pool(cast('toll_the_dead'), fresh)).toBe('2d8');
        expect(saveStepOf(cast('toll_the_dead')).save).toMatchObject({ ability: 'wisdom', on_success: 'none' });
        expect(pool(cast('sacred_flame'))).toBe('2d8');
        expect(pool(cast('sacred_flame'), fresh)).toBe('2d8');
        expect(summarizeSaveStep(saveStepOf(cast('sacred_flame')))).toEqual({
            dc: 15,
            ability: 'Dexterity',
            damage: '2d8 radiant',
            onSuccess: 'none',
        });
        expect(plannedAttackTitle(cast('toll_the_dead'), cast('toll_the_dead').turn.attacks[0])).toBe('Toll the Dead');
    });

    test("the target's health is described only for a turn that casts Toll the Dead", () => {
        expect(describeTargetHealth(cast('toll_the_dead'), true)).toBe('a hurt target');
        expect(describeTargetHealth(cast('toll_the_dead'), false)).toBe('a target at full health');
        expect(describeTargetHealth(cast('sacred_flame'), false)).toBeNull();
        expect(describeTargetHealth(ROGUE, false)).toBeNull();
    });

    test('attack spells and the example fixtures are unchanged by the target health', () => {
        const fresh = { ...DEFAULT_SCENARIO, targetHurt: false };

        expect(buildRequest(WARLOCK, fresh, DEFAULT_RUN_SETTINGS)).toEqual(warlockFixture);
        expect(buildRequest(ROGUE, fresh, DEFAULT_RUN_SETTINGS)).toEqual(fixture);
    });
});

describe('Hex and Hunter\'s Mark on the target', () => {
    const WARLOCK = AGONISING_WARLOCK.build;
    const marked = (build: Build, mark: Mark) => updateTurn(build, { mark });
    const markOf = (s: AttackStepRequest) =>
        s.attack.damage.components.filter((c) => c.source.name === 'Hex' || c.source.name === "Hunter's Mark");

    test('Hex adds 1d6 necrotic to an Eldritch Blast step, so each of its beams gets it', () => {
        const s = step(marked(WARLOCK, 'hex'));

        expect(markOf(s)).toEqual([
            { source: { kind: 'spell', name: 'Hex' }, flat_bonus: 0, pool_label: '1d6', damage_type: 'necrotic', dice_modifiers: [] },
        ]);
        expect(s.attack_count).toBe(2);
        expect(summarizeStep(s).damage).toBe('1d10 + 4 force + 1d6 necrotic');
        expect(stepMark(s)).toBe('Hex');
        expect(stepMark(step(WARLOCK))).toBeNull();
    });

    test('Hex adds to every weapon hit, melee, off hand or ranged, with the weapon dice modifiers', () => {
        const rogue = marked(ROGUE, 'hex');
        const fighter = marked(FIGHTER, 'hex');

        expect(markOf(step(rogue, DEFAULT_SCENARIO, 0))).toHaveLength(1);
        expect(markOf(step(rogue, DEFAULT_SCENARIO, 1))).toHaveLength(1);
        expect(markOf(step(marked(soldier('shortbow'), 'hex')))[0]).toMatchObject({ damage_type: 'necrotic' });
        // The Champion's greataxe: Great Weapon Fighting and Savage Attacker reroll its dice too.
        expect(markOf(step(fighter))[0].dice_modifiers).toEqual(['great_weapon_fighting', 'savage_attacker']);
        // Sneak Attack is still once per turn, on its own.
        expect(step(rogue).attack.once_per_turn_damage).toEqual(step(ROGUE).attack.once_per_turn_damage);
    });

    test("Hunter's Mark adds 1d6 of the weapon's type to weapon hits, and nothing to spells", () => {
        const rogue = marked(ROGUE, 'hunters_mark');

        expect(markOf(step(rogue, DEFAULT_SCENARIO, 1))).toEqual([
            {
                source: { kind: 'spell', name: "Hunter's Mark" },
                flat_bonus: 0,
                pool_label: '1d6',
                damage_type: 'piercing',
                dice_modifiers: [],
            },
        ]);
        expect(markOf(step(marked(FIGHTER, 'hunters_mark')))[0].damage_type).toBe('slashing');
        expect(markOf(step(marked(WARLOCK, 'hunters_mark')))).toEqual([]);
    });

    test('saves never get a mark, and no mark leaves the fixtures unchanged', () => {
        const fireball = setSpell(marked(WARLOCK, 'hex'), 'attack-1', 'fireball');
        const compiled = compileAttack(fireball, DEFAULT_SCENARIO, fireball.turn.attacks[0], 0);

        expect(isAttackStep(compiled)).toBe(false);
        expect(JSON.stringify(compiled)).not.toContain('Hex');
        expect(buildRequest(marked(WARLOCK, 'none'), DEFAULT_SCENARIO, DEFAULT_RUN_SETTINGS)).toEqual(warlockFixture);
    });
});

describe('bonuses from gear and effects (S12)', () => {
    const WARLOCK = AGONISING_WARLOCK.build;
    const FIRE_AND_RADIANT = [extra('fire', 1, 'd4'), extra('radiant', 0, 'd4', 2)];

    test('weapon attacks: each attack roll bonus joins Bless, on both hands, under its name', () => {
        const geared = updateWeaponBonuses(ROGUE, { toHit: [toHit(2), toHit(0, 1, 'd4')] });

        expect(bonusTotal(step(geared))).toBe(bonusTotal(step(ROGUE)) + 2);
        expect(summarizeStep(step(geared)).toHit).toBe('+9 + 1d4');
        expect(summarizeStep(step(updateTurn(geared, { blessed: true }))).toHit).toBe('+9 + 1d4 + 1d4');
        expect(step(geared, DEFAULT_SCENARIO, 1).attack.attack_bonus.components).toContainEqual({
            source: { kind: 'other', name: 'Weapon attack bonus' },
            flat: 0,
            pool_label: '1d4',
        });
        // Dice and a flat amount in one row make one component, under the row's name.
        const named = updateWeaponBonuses(ROGUE, { toHit: [toHit(2, 1, 'd6', '  Gloves of Archery ')] });
        expect(step(named).attack.attack_bonus.components).toContainEqual({
            source: { kind: 'other', name: 'Gloves of Archery' },
            flat: 2,
            pool_label: '1d6',
        });
        expect(summarizeStep(step(named)).toHit).toBe('+9 + 1d6');
        // Spells don't get them.
        expect(step(updateWeaponBonuses(WARLOCK, { toHit: [toHit(2, 1, 'd4')] }))).toEqual(step(WARLOCK));
    });

    test('a row that adds nothing (0 dice, 0 flat) is left out', () => {
        const empty = updateWeaponBonuses(FIGHTER, {
            toHit: [toHit(0, 0, 'd20')],
            extraDamage: [extra('fire', 0, 'd8')],
        });
        expect(step(empty)).toEqual(step(FIGHTER));
        expect(step(updateMainHand(FIGHTER, { extraDamage: [extra('cold', 0, 'd4')] }))).toEqual(step(FIGHTER));
        expect(step(updateSpellBonuses(WARLOCK, { toHit: [toHit(0)] }))).toEqual(step(WARLOCK));
    });

    test('weapon extra damage: dice take the dice modifiers; a flat amount has no dice to modify', () => {
        const s = step(updateWeaponBonuses(FIGHTER, { extraDamage: FIRE_AND_RADIANT }));

        expect(damageNamed(s, 'Bonus fire damage (weapon attacks)')).toEqual({
            source: { kind: 'other', name: 'Bonus fire damage (weapon attacks)' },
            flat_bonus: 0,
            pool_label: '1d4',
            damage_type: 'fire',
            dice_modifiers: ['great_weapon_fighting', 'savage_attacker'],
        });
        expect(damageNamed(s, 'Bonus radiant damage (weapon attacks)')).toEqual({
            source: { kind: 'other', name: 'Bonus radiant damage (weapon attacks)' },
            flat_bonus: 2,
            pool_label: null,
            damage_type: 'radiant',
            dice_modifiers: [],
        });
        expect(summarizeStep(s).damage).toBe('1d12 + 6 slashing + 1d4 fire + 2 radiant');
        // Sneak Attack stays its own once-per-turn rider.
        const rogue = step(updateWeaponBonuses(ROGUE, { extraDamage: FIRE_AND_RADIANT }));
        expect(rogue.attack.once_per_turn_damage).toEqual(step(ROGUE).attack.once_per_turn_damage);
    });

    test('a named row of dice and a flat amount is one component, with any die up to d20', () => {
        const s = step(updateWeaponBonuses(FIGHTER, { extraDamage: [extra('fire', 2, 'd20', 3, 'Flame Tongue')] }));

        expect(damageNamed(s, 'Flame Tongue')).toEqual({
            source: { kind: 'other', name: 'Flame Tongue' },
            flat_bonus: 3,
            pool_label: '2d20',
            damage_type: 'fire',
            dice_modifiers: ['great_weapon_fighting', 'savage_attacker'],
        });
        expect(summarizeStep(s).damage).toBe('1d12 + 6 slashing + 2d20 fire + 3 fire');
    });

    test("a weapon's own extra damage can be a flat amount; of its own type it joins the weapon's", () => {
        const own = (extraDamage: ExtraDamage[]) => step(updateMainHand(FIGHTER, { extraDamage }));

        expect(damageNamed(own([extra('fire', 0, 'd4', 3)]), 'Extra fire damage')).toEqual({
            source: { kind: 'item', name: 'Extra fire damage' },
            flat_bonus: 3,
            pool_label: null,
            damage_type: 'fire',
            dice_modifiers: [],
        });
        expect(summarizeStep(own([extra('fire', 0, 'd4', 3)])).damage).toBe('1d12 + 6 slashing + 3 fire');
        expect(summarizeStep(own([extra('slashing', 0, 'd4', 3)])).damage).toBe('1d12 + 9 slashing');
        expect(damageNamed(own([extra('fire', 1, 'd6', 0, 'Flame blade')]), 'Flame blade')?.source).toEqual({
            kind: 'item',
            name: 'Flame blade',
        });
    });

    test('spells: attack roll bonuses, and extra damage on each beam, with no dice modifiers', () => {
        const geared = updateSpellBonuses(WARLOCK, {
            toHit: [toHit(3, 1, 'd6', 'Arcane Acuity')],
            extraDamage: FIRE_AND_RADIANT,
        });
        const s = step(geared);

        expect(spellAttack(geared)).toEqual({ modifier: 4, gear: 3, bonus: 10 });
        expect(summarizeStep(s).toHit).toBe('+10 + 1d6');
        expect(s.attack_count).toBe(2);
        expect(summarizeStep(s).damage).toBe('1d10 + 4 force + 1d4 fire + 2 radiant');
        expect(damageNamed(s, 'Bonus fire damage (spells)')?.dice_modifiers).toEqual([]);
        // Weapon attacks don't get them.
        expect(step(updateSpellBonuses(ROGUE, { toHit: [toHit(3)], extraDamage: FIRE_AND_RADIANT }))).toEqual(
            step(ROGUE),
        );
    });

    test("spell save DC bonuses add up and raise a save spell's DC; extra spell damage doesn't reach saves", () => {
        const geared = updateSpellBonuses(WARLOCK, {
            saveDc: [
                { name: 'Arcane Acuity', flat: 2 },
                { name: '', flat: 1 },
            ],
            extraDamage: FIRE_AND_RADIANT,
        });
        const fireball = setSpell(geared, 'attack-1', 'fireball');
        const compiled = compileAttack(fireball, DEFAULT_SCENARIO, fireball.turn.attacks[0], 0);
        if (isAttackStep(compiled)) {
            throw new Error('Expected a save step');
        }

        expect(spellSaveDc(geared)).toBe(8 + 3 + 4 + 3);
        expect(compiled.save.dc).toBe(18);
        expect(compiled.save.damage.components).toHaveLength(1);
    });
});

describe('the request size (L1b)', () => {
    test("the largest turn the app allows stays far under the server's 128 KB body cap", () => {
        // Every list full, every name and number at its most, on 8 weapon attacks.
        const name = 'x'.repeat(MAX_NAME_LENGTH);
        const full = <T,>(row: T): T[] => Array.from({ length: MAX_BONUS_ROWS }, () => row);
        const roll = { name, count: MAX_BONUS_DICE, die: 'd20', flat: MAX_BONUS_FLAT } as const;
        const extra = full<ExtraDamage>({ ...roll, damageType: 'lightning' });
        const geared = updateWeaponBonuses(
            updateOffHandWeapon(updateMainHand(ROGUE, { extraDamage: extra }), { extraDamage: extra }),
            { toHit: full<AttackRollBonus>(roll), extraDamage: extra },
        );
        const build = fillTurn(
            updateTurn(updateCharacter(geared, { attacksPerAction: MAX_ATTACKS_PER_ACTION, fastHands: true }), {
                actionSurge: true,
                blessed: true,
            }),
        );

        const body = JSON.stringify(buildRequest(build, DEFAULT_SCENARIO, DEFAULT_RUN_SETTINGS));

        expect(build.turn.attacks).toHaveLength(8);
        // Over the cap, the server would answer 413 before its clearer 422 on the turn's cost.
        expect(body.length).toBeLessThan(64 * 1024);
    });
});

describe('parseSeed', () => {
    test('treats blank as unseeded and accepts whole numbers', () => {
        expect(parseSeed('')).toBeNull();
        expect(parseSeed('   ')).toBeNull();
        expect(parseSeed(' 42 ')).toBe(42);
        expect(parseSeed('-3')).toBe(-3);
    });

    test.each(['1.5', 'abc', '1e3', '99999999999999999999'])('rejects %s', (text) => {
        expect(() => parseSeed(text)).toThrow(RangeError);
    });
});
