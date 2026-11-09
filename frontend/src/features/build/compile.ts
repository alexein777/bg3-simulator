// Turn a build into the engine's turn plan. Each rule here is listed with its
// evidence in docs/mechanics.md ("UI build rules"). Run validateSimulation
// first: compiling an invalid build throws.
import type {
    AttackBonusComponentRequest,
    DamageComponentRequest,
    DamageDiceModifier,
    SourceRefRequest,
    TargetDefensesRequest,
    TurnBudgetSpecRequest,
    TurnPlanRequest,
    TurnSimulationRequest,
    TurnStepRequest,
} from '../../api/types';
import type {
    Build,
    Character,
    Defense,
    PlannedAttack,
    RunSettings,
    Scenario,
    TargetDefense,
    WeaponSlot,
} from './model';
import { offHandWeapon, turnResources, weaponSlotFor } from './model';
import {
    ABILITY_NAMES,
    TARGET_DAMAGE_TYPES,
    abilityModifier,
    formatModifier,
    proficiencyBonus,
} from './rules';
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
 * Which ability the equipped weapons attack with, e.g. "Your attacks use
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
        return `Your attacks use ${uses[0].ability}.`;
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

/** Null when the attack's hand holds no weapon. */
export function attackContext(build: Build, attack: PlannedAttack): AttackContext | null {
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
    attack: PlannedAttack,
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
    const first = build.turn.attacks.find((attack) => {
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

export function compileAttack(
    build: Build,
    scenario: Scenario,
    attack: PlannedAttack,
    index: number,
): TurnStepRequest {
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
    for (const extra of slot.extraDamage) {
        damage.push({
            source: { kind: 'item', name: `Extra ${extra.damageType} damage` },
            flat_bonus: 0,
            pool_label: extra.dice,
            damage_type: extra.damageType,
            dice_modifiers: diceModifiers,
        });
    }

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
 * action, and the budget has actions x attacks-per-action of them. This is
 * exact here because every action in a compiled plan is an attack.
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
};

/** Describe what the engine will roll, read back from the compiled step. */
export function summarizeStep(step: TurnStepRequest): AttackSummary {
    const { attack } = step;
    const bonusFlat = attack.attack_bonus.components.reduce((sum, c) => sum + c.flat, 0);
    const bonusDice = attack.attack_bonus.components.flatMap((c) =>
        c.pool_label ? [c.pool_label] : [],
    );

    const [weaponDamage, ...otherDamage] = attack.damage.components;
    const damageFlat = attack.damage.components.reduce((sum, c) => sum + c.flat_bonus, 0);
    const extraDice = otherDamage.flatMap((c) =>
        c.pool_label ? [`${c.pool_label} ${c.damage_type}`] : [],
    );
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
    };
}
