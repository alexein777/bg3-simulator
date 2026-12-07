// Turn a build into the engine's turn plan. Each rule here is listed with its
// evidence in docs/rules/mechanics.md ("UI build rules"). Run validateSimulation
// first: compiling an invalid build throws.
import type {
    AttackBonusComponentRequest,
    DamageComponentRequest,
    AttackStepRequest,
    DamageDiceModifier,
    DamageType,
    RollMode,
    SaveStepRequest,
    SourceRefRequest,
    TargetDefensesRequest,
    TargetSavesRequest,
    TurnBudgetSpecRequest,
    TurnPlanRequest,
    TurnSimulationRequest,
    TurnStepRequest,
} from '../../api/types';
import { isEmptyRoll, poolLabel } from './bonuses';
import type {
    AttackBonuses,
    AttackRollBonus,
    Build,
    Character,
    Defense,
    ExtraDamage,
    PlannedAttack,
    AttackRollItem,
    RunSettings,
    SaveBonuses,
    SaveCast,
    Scenario,
    SpellAttackCast,
    SpellCast,
    TargetDefense,
    WeaponAttack,
    WeaponSlot,
} from './model';
import {
    CUSTOM_SAVE,
    CUSTOM_SPELL,
    isCatalogCast,
    isSaveCast,
    isWeaponAttack,
    offHandWeapon,
    turnResources,
    weaponSlotFor,
} from './model';
import {
    ABILITIES,
    ABILITY_NAMES,
    TARGET_DAMAGE_TYPES,
    abilityModifier,
    formatModifier,
    proficiencyBonus,
} from './rules';
import {
    HURT_TARGET,
    customSpellAttack,
    customSpellSave,
    spellAttackAt,
    spellById,
    spellSaveAt,
    type SpellTarget,
    type SaveOutcome,
    type SpellAttack,
    type SpellSave,
} from './spells';
import { isRanged, weaponById, type Weapon } from './weapons';

export type AttackAbility = 'strength' | 'dexterity';

const PROFICIENCY: SourceRefRequest = { kind: 'proficiency', name: 'Proficiency' };
const ENCHANTMENT: SourceRefRequest = { kind: 'weapon', name: 'Weapon enchantment' };
const ARCHERY: SourceRefRequest = { kind: 'class_feature', name: 'Archery' };
const DUELLING: SourceRefRequest = { kind: 'class_feature', name: 'Duelling' };
const GREAT_WEAPON_MASTER: SourceRefRequest = { kind: 'feat', name: 'Great Weapon Master' };
const SHARPSHOOTER: SourceRefRequest = { kind: 'feat', name: 'Sharpshooter' };
const BLESS: SourceRefRequest = { kind: 'spell', name: 'Bless' };
// One source for every attack, so all attacks share one use per turn.
export const SNEAK_ATTACK: SourceRefRequest = { kind: 'class_feature', name: 'Sneak Attack' };
const AGONISING_BLAST: SourceRefRequest = { kind: 'class_feature', name: 'Agonising Blast' };
export const HEX: SourceRefRequest = { kind: 'spell', name: 'Hex' };
export const HUNTERS_MARK: SourceRefRequest = { kind: 'spell', name: "Hunter's Mark" };
/** A group's attack roll bonuses from gear and effects (S12), each under its name, if any. */
function gearAttackBonus(fallbackName: string, bonuses: readonly AttackRollBonus[]): AttackBonusComponentRequest[] {
    return bonuses
        .filter((bonus) => !isEmptyRoll(bonus))
        .map((bonus) => ({
            source: { kind: 'other', name: bonus.name.trim() || fallbackName },
            flat: bonus.flat,
            pool_label: poolLabel(bonus),
        }));
}

/**
 * One row of extra damage on a hit: its dice plus its flat amount. The dice
 * take the attack's dice modifiers and double on a crit; the flat amount is
 * added once. Null for a row that adds nothing.
 */
function extraDamageComponent(
    source: SourceRefRequest,
    extra: ExtraDamage,
    diceModifiers: DamageDiceModifier[],
): DamageComponentRequest | null {
    if (isEmptyRoll(extra)) {
        return null;
    }
    const pool = poolLabel(extra);
    return {
        source,
        flat_bonus: extra.flat,
        pool_label: pool,
        damage_type: extra.damageType,
        dice_modifiers: pool === null ? [] : diceModifiers,
    };
}

/** Extra damage rows, each under its name, or `fallbackName` for its type. */
function extraDamageComponents(
    kind: SourceRefRequest['kind'],
    fallbackName: (extra: ExtraDamage) => string,
    rows: readonly ExtraDamage[],
    diceModifiers: DamageDiceModifier[],
): DamageComponentRequest[] {
    return rows.flatMap((extra) => {
        const component = extraDamageComponent(
            { kind, name: extra.name.trim() || fallbackName(extra) },
            extra,
            diceModifiers,
        );
        return component === null ? [] : [component];
    });
}

/** A group's extra damage from gear and effects (S12). */
function gearDamage(
    group: 'weapon attacks' | 'spells',
    bonuses: AttackBonuses,
    diceModifiers: DamageDiceModifier[],
): DamageComponentRequest[] {
    return extraDamageComponents(
        'other',
        (extra) => `Bonus ${extra.damageType} damage (${group})`,
        bonuses.extraDamage,
        diceModifiers,
    );
}

/**
 * The 1d6 of the turn's mark on the target, if this hit gets it (S10, bg3.wiki):
 * Hex on any hit from an attack roll (necrotic), Hunter's Mark on weapon hits
 * only (the weapon's type). `weaponType` is null for a spell attack. Its dice
 * take the attack's dice modifiers, like extra weapon damage, and double on a
 * crit like every damage die (both inferred).
 */
export function markDamage(
    build: Build,
    weaponType: DamageType | null,
    diceModifiers: DamageDiceModifier[],
): DamageComponentRequest[] {
    const { mark } = build.turn;
    if (mark === 'hex') {
        return [{ source: HEX, flat_bonus: 0, pool_label: '1d6', damage_type: 'necrotic', dice_modifiers: diceModifiers }];
    }
    if (mark === 'hunters_mark' && weaponType !== null) {
        return [
            { source: HUNTERS_MARK, flat_bonus: 0, pool_label: '1d6', damage_type: weaponType, dice_modifiers: diceModifiers },
        ];
    }
    return [];
}

/** BG3: ranged weapons use DEX, finesse the higher of STR and DEX, others STR. */
export function attackAbility(character: Character, weapon: Weapon): AttackAbility {
    if (isRanged(weapon)) {
        return 'dexterity';
    }
    const { strength, dexterity } = character.abilities;
    if (weapon.finesse && dexterity >= strength) {
        return 'dexterity';
    }
    return 'strength';
}

/**
 * Which ability the equipped weapons attack with, e.g. "Your weapon attacks use
 * Dexterity." or "Rapier attacks use Strength; Shortbow attacks use Dexterity."
 */
export function attackAbilityNote(build: Build): string {
    const uses = [build.mainHand, offHandWeapon(build)]
        .filter((slot): slot is WeaponSlot => slot !== null)
        .map((slot) => weaponById(slot.weaponId))
        .map((weapon) => ({
            weapon: weapon.name,
            ability: ABILITY_NAMES[attackAbility(build.character, weapon)],
        }));
    if (uses.every((use) => use.ability === uses[0].ability)) {
        return `Your weapon attacks use ${uses[0].ability}.`;
    }
    return `${uses.map((use) => `${use.weapon} attacks use ${use.ability}`).join('; ')}.`;
}

/** Everything about one planned attack that the rules depend on. */
export type AttackContext = {
    slot: WeaponSlot;
    weapon: Weapon;
    ranged: boolean;
    /** A Two-Handed weapon, or a Versatile one with an empty off hand (no shield). */
    twoHandedGrip: boolean;
    ability: AttackAbility;
    abilityModifier: number;
};

/** Null for a spell, and when the attack's hand holds no weapon. */
export function attackContext(build: Build, attack: PlannedAttack): AttackContext | null {
    if (attack.kind !== 'weapon') {
        return null;
    }
    const slot = weaponSlotFor(build, attack.hand);
    if (slot === null) {
        return null;
    }
    const weapon = weaponById(slot.weaponId);
    const ability = attackAbility(build.character, weapon);
    return {
        slot,
        weapon,
        ranged: isRanged(weapon),
        twoHandedGrip:
            weapon.twoHanded ||
            (weapon.versatileDice !== null &&
                attack.hand === 'main' &&
                build.offHand.kind === 'empty'),
        ability,
        abilityModifier: abilityModifier(build.character.abilities[ability]),
    };
}

export type SneakAttackStatus =
    | 'eligible'
    | 'no_sneak_attack'
    | 'weapon'
    | 'disadvantage'
    | 'needs_advantage_or_ally';

/** BG3: finesse or ranged weapon, advantage or an ally next to the target, no disadvantage. */
export function sneakAttackStatus(
    build: Build,
    scenario: Scenario,
    attack: WeaponAttack,
    weapon: Weapon,
): SneakAttackStatus {
    if (build.character.sneakAttackDice === 0) {
        return 'no_sneak_attack';
    }
    if (!weapon.finesse && !isRanged(weapon)) {
        return 'weapon';
    }
    if (attack.rollMode === 'disadvantage') {
        return 'disadvantage';
    }
    if (attack.rollMode !== 'advantage' && !scenario.allyNextToTarget) {
        return 'needs_advantage_or_ally';
    }
    return 'eligible';
}

/**
 * The first planned attack that can Sneak Attack, or null. Sneak Attack is
 * added once per turn, to the first eligible attack that hits (D6). This
 * attack gets it on any hit; later eligible attacks only if it's still unused.
 */
export function firstSneakAttackId(build: Build, scenario: Scenario): string | null {
    const first = build.turn.attacks.filter(isWeaponAttack).find((attack) => {
        const context = attackContext(build, attack);
        return (
            context !== null &&
            sneakAttackStatus(build, scenario, attack, context.weapon) === 'eligible'
        );
    });
    return first?.id ?? null;
}

/** e.g. "Dagger +1". */
export function weaponLabel(weapon: Weapon, slot: WeaponSlot): string {
    return slot.enchantment > 0 ? `${weapon.name} +${slot.enchantment}` : weapon.name;
}

/** A planned attack's card title: "Main hand: Dagger +1", "Off hand", "Eldritch Blast" or a save's name. */
export function plannedAttackTitle(build: Build, attack: PlannedAttack): string {
    if (attack.kind === 'spell') {
        switch (attack.spellId) {
            case CUSTOM_SAVE:
                return customSpellSave(attack.save).name;
            case CUSTOM_SPELL:
                return customSpellAttack(attack.custom).name;
            default:
                return spellById(attack.spellId).name;
        }
    }
    const hand = attack.hand === 'main' ? 'Main hand' : 'Off hand';
    const context = attackContext(build, attack);
    return context ? `${hand}: ${weaponLabel(context.weapon, context.slot)}` : hand;
}

/** "2 beams" for Eldritch Blast (its `rollsName`), "3 attack rolls" otherwise; null for a single roll. */
export function attackRollsLabel(attack: AttackRollItem, attackRolls: number): string | null {
    if (attackRolls <= 1) {
        return null;
    }
    const rollsName =
        attack.kind === 'spell' && attack.spellId !== CUSTOM_SPELL
            ? spellById(attack.spellId).rollsName
            : 'attack rolls';
    return `${attackRolls} ${rollsName}, each rolls to hit`;
}

/** One planned attack or spell as an engine turn step. */
export function compileAttack(
    build: Build,
    scenario: Scenario,
    attack: PlannedAttack,
    index: number,
): TurnStepRequest {
    return attack.kind === 'weapon'
        ? compileWeaponAttack(build, scenario, attack, index)
        : compileSpell(build, scenario, attack, index);
}

/**
 * BG3 (bg3.wiki, Saving throw): spell save DC = 8 + proficiency + spellcasting
 * modifier, plus any DC bonus from gear and effects (S12).
 */
export function spellSaveDc(build: Build): number {
    return 8 + proficiencyBonus(build.character.level) + spellAttack(build).modifier + gearSaveDc(build);
}

/** The spell save DC bonuses from gear and effects, added up (S12). */
export function gearSaveDc(build: Build): number {
    return build.bonuses.spells.saveDc.reduce((sum, bonus) => sum + bonus.flat, 0);
}

/**
 * The spell attack roll's flat parts: d20 + spellcasting modifier +
 * proficiency, plus the flat bonuses from gear and effects (`gear`, S12).
 * Dice (Bless, gear dice) come on top.
 */
export function spellAttack(build: Build): { modifier: number; gear: number; bonus: number } {
    const { character } = build;
    const modifier = abilityModifier(character.abilities[character.spellcastingAbility]);
    const gear = build.bonuses.spells.toHit.reduce((sum, bonus) => sum + bonus.flat, 0);
    return { modifier, gear, bonus: modifier + proficiencyBonus(character.level) + gear };
}

/** Lowest natural roll that crits a spell: Spell Sniper lowers it by one more. */
export function spellCritThreshold(character: Character): number {
    return character.critThreshold - (character.feats.spellSniper ? 1 : 0);
}

/**
 * The target's health in words, when the turn casts a spell whose dice depend
 * on it (Toll the Dead): "a hurt target" or "a target at full health". Null
 * otherwise.
 */
export function describeTargetHealth(build: Build, targetHurt: boolean): string | null {
    const depends = build.turn.attacks.some(
        (attack) => isCatalogCast(attack) && spellById(attack.spellId).fullHealthDie !== undefined,
    );
    if (!depends) {
        return null;
    }
    return targetHurt ? 'a hurt target' : 'a target at full health';
}

/** The target's state that a spell can depend on (Toll the Dead's dice). */
export function spellTarget(scenario: Scenario): SpellTarget {
    return { hurt: scenario.targetHurt };
}

/**
 * What a planned cast rolls, in plain numbers: a catalog spell at the
 * character's level, or a custom spell attack as typed.
 */
export function castSpellAttack(build: Build, cast: SpellAttackCast, target: SpellTarget = HURT_TARGET): SpellAttack {
    return cast.spellId === CUSTOM_SPELL
        ? customSpellAttack(cast.custom)
        : spellAttackAt(
              spellById(cast.spellId),
              build.character.level,
              { slot: cast.slot, damageType: cast.damageType },
              target,
          );
}

/** What the target saves against, in plain numbers: a catalog save spell, or a custom one as typed. */
export function castSpellSave(build: Build, cast: SaveCast, target: SpellTarget): SpellSave {
    return cast.spellId === CUSTOM_SAVE
        ? customSpellSave(cast.save)
        : spellSaveAt(
              spellById(cast.spellId),
              build.character.level,
              { slot: cast.slot, damageType: cast.damageType },
              target,
          );
}

function compileSpell(build: Build, scenario: Scenario, cast: SpellCast, index: number): TurnStepRequest {
    const target = spellTarget(scenario);
    return isSaveCast(cast)
        ? compileSpellSave(build, castSpellSave(build, cast, target), index)
        : compileSpellAttack(build, castSpellAttack(build, cast, target), cast.rollMode, index);
}

/**
 * Any saving-throw spell, from its numbers alone: the target saves against your
 * spell save DC, taking the damage on a failure and half or none on a success.
 * It takes a whole action, like a spell attack. The target rolls normally:
 * where its advantage comes from (e.g. Magic Resistance) is the target's, and
 * isn't modeled yet. Saves never crit, and nothing of yours adds to the
 * damage (S11a).
 */
export function compileSpellSave(build: Build, save: SpellSave, index: number): SaveStepRequest {
    const { character } = build;
    const name = `${index + 1}. ${save.name}`;
    return {
        name,
        cost: { kind: 'action', amount: character.attacksPerAction },
        save: {
            name,
            dc: spellSaveDc(build),
            ability: save.ability,
            damage: {
                components: [
                    {
                        source: { kind: 'spell', name: save.name },
                        flat_bonus: 0,
                        pool_label: `${save.dice}${save.die}`,
                        damage_type: save.damageType,
                        dice_modifiers: [],
                    },
                ],
            },
            on_success: save.onSuccess,
            spec: { mode: 'normal', halfling_luck: false },
        },
    };
}

/**
 * Any spell attack, from its numbers alone: no rule here depends on which
 * spell it is. A cast takes a whole action, i.e. attacks-per-action of the
 * compiled budget's attack-sized actions (exact, see turnResources). Weapon
 * features (Sneak Attack, fighting styles, GWM, Savage Attacker, enchantment)
 * don't apply to spells.
 */
export function compileSpellAttack(
    build: Build,
    spell: SpellAttack,
    rollMode: RollMode,
    index: number,
): AttackStepRequest {
    const { character } = build;
    const { modifier } = spellAttack(build);

    const attackBonus: AttackBonusComponentRequest[] = [];
    if (modifier !== 0) {
        attackBonus.push({
            source: { kind: 'attribute', name: ABILITY_NAMES[character.spellcastingAbility] },
            flat: modifier,
            pool_label: null,
        });
    }
    attackBonus.push({ source: PROFICIENCY, flat: proficiencyBonus(character.level), pool_label: null });
    if (build.turn.blessed) {
        attackBonus.push({ source: BLESS, flat: 0, pool_label: '1d4' });
    }
    attackBonus.push(...gearAttackBonus('Spell attack bonus', build.bonuses.spells.toHit));

    const damage: DamageComponentRequest[] = [
        {
            source: { kind: 'spell', name: spell.name },
            flat_bonus: 0,
            pool_label: `${spell.dice}${spell.die}`,
            damage_type: spell.damageType,
            dice_modifiers: [],
        },
    ];
    const charisma = abilityModifier(character.abilities.charisma);
    if (spell.agonisingBlast && character.agonisingBlast && charisma > 0) {
        damage.push({
            source: AGONISING_BLAST,
            flat_bonus: charisma,
            pool_label: null,
            damage_type: spell.damageType,
            dice_modifiers: [],
        });
    }
    // On each attack roll's hit (each beam), like Agonising Blast.
    damage.push(...gearDamage('spells', build.bonuses.spells, []));
    damage.push(...markDamage(build, null, []));

    const name = `${index + 1}. ${spell.name}`;
    return {
        name,
        cost: { kind: 'action', amount: character.attacksPerAction },
        attack: {
            name,
            attack_bonus: { components: attackBonus },
            damage: { components: damage },
            spec: { mode: rollMode, halfling_luck: character.halflingLuck },
            crit_min: spellCritThreshold(character),
            once_per_turn_damage: [],
        },
        ...(spell.attackRolls > 1 ? { attack_count: spell.attackRolls } : {}),
    };
}

function compileWeaponAttack(
    build: Build,
    scenario: Scenario,
    attack: WeaponAttack,
    index: number,
): AttackStepRequest {
    const context = attackContext(build, attack);
    if (context === null) {
        throw new Error(`Attack ${attack.id} has no weapon in its hand`);
    }
    const { character } = build;
    const { slot, weapon, ranged, twoHandedGrip, ability } = context;
    const melee = !ranged;
    const style = character.fightingStyle;
    const abilitySource: SourceRefRequest = { kind: 'attribute', name: ABILITY_NAMES[ability] };

    const allInSource =
        character.feats.greatWeaponMaster && melee && twoHandedGrip
            ? GREAT_WEAPON_MASTER
            : character.feats.sharpshooter && ranged
              ? SHARPSHOOTER
              : null;

    const attackBonus: AttackBonusComponentRequest[] = [];
    const addBonus = (source: SourceRefRequest, flat: number, pool: string | null = null) =>
        attackBonus.push({ source, flat, pool_label: pool });
    if (context.abilityModifier !== 0) {
        addBonus(abilitySource, context.abilityModifier);
    }
    addBonus(PROFICIENCY, proficiencyBonus(character.level));
    if (slot.enchantment > 0) {
        addBonus(ENCHANTMENT, slot.enchantment);
    }
    if (style === 'archery' && ranged) {
        addBonus(ARCHERY, 2);
    }
    if (allInSource) {
        addBonus(allInSource, -5);
    }
    if (build.turn.blessed) {
        addBonus(BLESS, 0, '1d4');
    }
    attackBonus.push(...gearAttackBonus('Weapon attack bonus', build.bonuses.weapons.toHit));

    // BG3 order: GWF rerolls first, then Savage Attacker. Both apply to every
    // damage die of the attack (weapon, extra damage and Sneak Attack).
    const diceModifiers: DamageDiceModifier[] = [];
    if (style === 'great_weapon_fighting' && melee && twoHandedGrip) {
        diceModifiers.push('great_weapon_fighting');
    }
    if (character.feats.savageAttacker && melee) {
        diceModifiers.push('savage_attacker');
    }

    // Off-hand attacks add the ability modifier only with Two-Weapon Fighting.
    const damageModifier =
        attack.hand === 'main' || style === 'two_weapon_fighting' ? context.abilityModifier : 0;
    const damage: DamageComponentRequest[] = [
        {
            source: {
                kind: 'weapon',
                name: `${weapon.name} (${attack.hand === 'main' ? 'main hand' : 'off hand'})`,
            },
            pool_label: twoHandedGrip && weapon.versatileDice ? weapon.versatileDice : weapon.dice,
            // A negative modifier can't be its own component (it needs dice).
            flat_bonus: Math.min(damageModifier, 0),
            damage_type: weapon.damageType,
            dice_modifiers: diceModifiers,
        },
    ];
    const addFlatDamage = (source: SourceRefRequest, amount: number) =>
        damage.push({
            source,
            flat_bonus: amount,
            pool_label: null,
            damage_type: weapon.damageType,
            dice_modifiers: [],
        });
    if (damageModifier > 0) {
        addFlatDamage(abilitySource, damageModifier);
    }
    if (slot.enchantment > 0) {
        addFlatDamage(ENCHANTMENT, slot.enchantment);
    }
    const duelling =
        style === 'dueling' &&
        melee &&
        attack.hand === 'main' &&
        !weapon.twoHanded &&
        build.offHand.kind !== 'weapon';
    if (duelling) {
        addFlatDamage(DUELLING, 2);
    }
    if (allInSource) {
        addFlatDamage(allInSource, 10);
    }
    damage.push(
        ...extraDamageComponents('item', (extra) => `Extra ${extra.damageType} damage`, slot.extraDamage, diceModifiers),
    );
    damage.push(...gearDamage('weapon attacks', build.bonuses.weapons, diceModifiers));
    damage.push(...markDamage(build, weapon.damageType, diceModifiers));

    const oncePerTurn: DamageComponentRequest[] =
        sneakAttackStatus(build, scenario, attack, weapon) === 'eligible'
            ? [
                  {
                      source: SNEAK_ATTACK,
                      flat_bonus: 0,
                      pool_label: `${character.sneakAttackDice}d6`,
                      // BG3: even off-hand Sneak Attacks use the main-hand weapon's type.
                      damage_type: weaponById(build.mainHand.weaponId).damageType,
                      dice_modifiers: diceModifiers,
                  },
              ]
            : [];

    const name = `${index + 1}. ${attack.hand === 'main' ? 'Main hand' : 'Off hand'}: ${weaponLabel(weapon, slot)}`;
    return {
        name,
        cost: { kind: attack.hand === 'main' ? 'action' : 'bonus_action', amount: 1 },
        attack: {
            name,
            attack_bonus: { components: attackBonus },
            damage: { components: damage },
            spec: { mode: attack.rollMode, halfling_luck: character.halflingLuck },
            crit_min: character.critThreshold,
            once_per_turn_damage: oncePerTurn,
        },
    };
}

/**
 * Extra Attack is compiled as extra actions: each main-hand attack costs one
 * action, a spell costs attacks-per-action of them, and the budget has
 * actions x attacks-per-action. This is exact (see turnResources).
 */
export function compileBuild(
    build: Build,
    scenario: Scenario,
): { plan: TurnPlanRequest; budget_spec: TurnBudgetSpecRequest } {
    const resources = turnResources(build);
    return {
        plan: {
            steps: build.turn.attacks.map((attack, index) =>
                compileAttack(build, scenario, attack, index),
            ),
        },
        budget_spec: { actions: resources.actionAttacks, bonus_actions: resources.bonusActions },
    };
}

const SEED_PATTERN = /^-?\d+$/;

/** Blank means unseeded (null). Throws on anything but a safe whole number. */
export function parseSeed(text: string): number | null {
    const trimmed = text.trim();
    if (trimmed === '') {
        return null;
    }
    const seed = Number(trimmed);
    if (!SEED_PATTERN.test(trimmed) || !Number.isSafeInteger(seed)) {
        throw new RangeError(`Invalid seed: ${text}`);
    }
    return seed;
}

const DEFENSE_LISTS: Record<Defense, keyof TargetDefensesRequest> = {
    resistant: 'resistances',
    vulnerable: 'vulnerabilities',
    immune: 'immunities',
};

/**
 * The target's defenses as the API takes them. Types are listed in
 * TARGET_DAMAGE_TYPES order, whatever order the rows are in, so reordering
 * rows doesn't change the request (and doesn't rerun A).
 */
export function compileDefenses(defenses: readonly TargetDefense[]): TargetDefensesRequest {
    const request: TargetDefensesRequest = { resistances: [], vulnerabilities: [], immunities: [] };
    for (const type of TARGET_DAMAGE_TYPES) {
        const row = defenses.find((d) => d.damageType === type);
        if (row !== undefined) {
            request[DEFENSE_LISTS[row.defense]].push(type);
        }
    }
    return request;
}

/** The target's save bonuses as the API takes them, in ability order. */
export function compileSaves(saves: SaveBonuses): TargetSavesRequest {
    return {
        strength: saves.strength,
        dexterity: saves.dexterity,
        constitution: saves.constitution,
        intelligence: saves.intelligence,
        wisdom: saves.wisdom,
        charisma: saves.charisma,
    };
}

export function buildRequest(
    build: Build,
    scenario: Scenario,
    settings: RunSettings,
): TurnSimulationRequest {
    return {
        iterations: settings.iterations,
        seed: parseSeed(settings.seed),
        target_ac: scenario.targetAc,
        ...compileBuild(build, scenario),
        target_defenses: compileDefenses(scenario.defenses),
        target_saves: compileSaves(scenario.saves),
    };
}

/** "and"-joined list: "fire", "fire and cold", "fire, cold and acid". */
function listText(items: readonly string[]): string {
    return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/**
 * The target's defenses in words, e.g. "resists slashing and piercing;
 * vulnerable to fire", or null when it has none.
 */
export function describeDefenses(defenses: TargetDefensesRequest): string | null {
    const parts = [
        defenses.resistances.length > 0 ? `resists ${listText(defenses.resistances)}` : null,
        defenses.vulnerabilities.length > 0
            ? `vulnerable to ${listText(defenses.vulnerabilities)}`
            : null,
        defenses.immunities.length > 0 ? `immune to ${listText(defenses.immunities)}` : null,
    ].filter((part): part is string => part !== null);
    return parts.length > 0 ? parts.join('; ') : null;
}

/** "STR", "DEX" and so on. */
export const ABILITY_SHORT_NAMES = {
    strength: 'STR',
    dexterity: 'DEX',
    constitution: 'CON',
    intelligence: 'INT',
    wisdom: 'WIS',
    charisma: 'CHA',
} as const;

/** The target's non-zero save bonuses in words, e.g. "saves DEX +3, WIS −1", or null. */
export function describeSaves(saves: TargetSavesRequest): string | null {
    const parts = ABILITIES.filter((ability) => saves[ability] !== 0).map(
        (ability) => `${ABILITY_SHORT_NAMES[ability]} ${formatModifier(saves[ability])}`,
    );
    return parts.length > 0 ? `saves ${parts.join(', ')}` : null;
}

// --- Plain-language summary of a compiled attack ---------------------------------

export type AttackSummary = {
    /** e.g. "+7" or "+7 + 1d4". */
    toHit: string;
    /** e.g. "1d4 + 5 piercing" or "1d12 + 6 slashing + 1d4 fire". */
    damage: string;
    /** e.g. "19–20", or null for a natural 20 only. */
    critRange: string | null;
    /** e.g. "2d6", or null when this attack can't Sneak Attack. */
    sneakAttack: string | null;
    diceModifiers: DamageDiceModifier[];
    /** Attack rolls for the one cost, e.g. 2 for two Eldritch Blast beams. */
    attackRolls: number;
};

/** Describe what the engine will roll, read back from the compiled step. */
export function summarizeStep(step: AttackStepRequest): AttackSummary {
    const { attack } = step;
    const bonusFlat = attack.attack_bonus.components.reduce((sum, c) => sum + c.flat, 0);
    const bonusDice = attack.attack_bonus.components.flatMap((c) =>
        c.pool_label ? [c.pool_label] : [],
    );

    const [weaponDamage, ...otherDamage] = attack.damage.components;
    // Flat damage of the attack's own type joins its dice ("1d12 + 6 slashing");
    // other types are listed on their own, like extra dice ("2 radiant").
    const ownType = (c: DamageComponentRequest) => c.damage_type === weaponDamage.damage_type;
    const damageFlat = attack.damage.components.filter(ownType).reduce((sum, c) => sum + c.flat_bonus, 0);
    // Each part names its type: "1d4 fire + 2 fire", so no number reads as the weapon's.
    const extraDice = otherDamage.flatMap((c) => [
        ...(c.pool_label ? [`${c.pool_label} ${c.damage_type}`] : []),
        ...(!ownType(c) && c.flat_bonus !== 0 ? [`${c.flat_bonus} ${c.damage_type}`] : []),
    ]);
    const flatText =
        damageFlat === 0 ? '' : ` ${damageFlat > 0 ? '+' : '−'} ${Math.abs(damageFlat)}`;

    const [rider] = attack.once_per_turn_damage;
    return {
        toHit: [formatModifier(bonusFlat), ...bonusDice].join(' + '),
        damage: [
            `${weaponDamage.pool_label}${flatText} ${weaponDamage.damage_type}`,
            ...extraDice,
        ].join(' + '),
        critRange: attack.crit_min < 20 ? `${attack.crit_min}–20` : null,
        sneakAttack: rider ? rider.pool_label : null,
        diceModifiers: weaponDamage.dice_modifiers,
        attackRolls: step.attack_count ?? 1,
    };
}

export type SaveSummary = {
    dc: number;
    /** e.g. "Dexterity". */
    ability: string;
    /** e.g. "8d6 fire". */
    damage: string;
    onSuccess: SaveOutcome;
};

/** Describe a save step, read back from the compiled step. */
export function summarizeSaveStep(step: SaveStepRequest): SaveSummary {
    const { save } = step;
    return {
        dc: save.dc,
        ability: ABILITY_NAMES[save.ability],
        damage: save.damage.components
            .map((c) => `${c.pool_label} ${c.damage_type}`)
            .join(' + '),
        onSuccess: save.on_success,
    };
}

/** The mark whose 1d6 a compiled attack adds ("Hex" or "Hunter's Mark"), or null. */
export function stepMark(step: AttackStepRequest): string | null {
    const marked = step.attack.damage.components.find(
        (c) => c.source.kind === 'spell' && (c.source.name === HEX.name || c.source.name === HUNTERS_MARK.name),
    );
    return marked ? marked.source.name : null;
}

/** Whether a compiled step makes attack rolls (rather than forcing a save). */
export function isAttackStep(step: TurnStepRequest): step is AttackStepRequest {
    return 'attack' in step;
}
