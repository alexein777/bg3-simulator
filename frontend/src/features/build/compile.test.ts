import { describe, expect, test } from 'vitest';

import type { DamageComponentRequest, TurnStepRequest } from '../../api/types';
import {
    attackAbility,
    attackAbilityNote,
    buildRequest,
    compileAttack,
    compileBuild,
    compileDefenses,
    describeDefenses,
    parseSeed,
    firstSneakAttackId,
    sneakAttackStatus,
    summarizeStep,
} from './compile';
import fixture from './fixtures/thief-rogue-4.request.json';
import {
    DEFAULT_RUN_SETTINGS,
    DEFAULT_SCENARIO,
    equipMainHand,
    setOffHand,
    setRollMode,
    updateAbilities,
    updateCharacter,
    updateFeats,
    updateMainHand,
    updateTurn,
    type Build,
    type Hand,
    type OffHand,
    type Scenario,
} from './model';
import { CHAMPION_FIGHTER, THIEF_ROGUE } from './presets';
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
        turn: { ...build.turn, attacks: [{ id: 'attack-1', hand, rollMode: 'normal' }] },
    };
}

function step(build: Build, scenario: Scenario = DEFAULT_SCENARIO, index = 0): TurnStepRequest {
    return compileAttack(build, scenario, build.turn.attacks[index], index);
}

function bonusTotal(s: TurnStepRequest): number {
    return s.attack.attack_bonus.components.reduce((sum, c) => sum + c.flat, 0);
}

function damageNamed(s: TurnStepRequest, name: string): DamageComponentRequest | undefined {
    return s.attack.damage.components.find((c) => c.source.name === name);
}

describe('the Thief Rogue example', () => {
    test('compiles to the shared request fixture the backend also tests', () => {
        expect(buildRequest(ROGUE, DEFAULT_SCENARIO, DEFAULT_RUN_SETTINGS)).toEqual(fixture);
    });

    test('summarizes like the old hand-built quickstart: +7 to hit, 1d4 + 5 and 1d4 + 1', () => {
        const [main, off] = compileBuild(ROGUE, DEFAULT_SCENARIO).plan.steps.map(summarizeStep);
        expect(main).toEqual({
            toHit: '+7',
            damage: '1d4 + 5 piercing',
            critRange: null,
            sneakAttack: '2d6',
            diceModifiers: [],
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
        expect(attackAbilityNote(ROGUE)).toBe('Your attacks use Dexterity.');
        expect(attackAbilityNote(FIGHTER)).toBe('Your attacks use Strength.');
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
            extraDamage: [{ dice: '1d4', damageType: 'fire' }],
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
    const attack = ROGUE.turn.attacks[0];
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
