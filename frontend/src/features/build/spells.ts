// Spells a turn can cast, from bg3.wiki (cantrips accessed 2026-11-09, leveled
// spells 2026-11-29; see docs/rules/mechanics.md, "Spells"). Every catalog entry is
// data in one shape: what a cast rolls at its base, and what each growth step
// adds (a cantrip tier, or a slot above the spell's level). spellAttackAt turns
// an entry into a SpellAttack, plain numbers that compile.ts compiles without
// knowing which spell it is, and spellSaveAt a spell the target saves against
// into a SpellSave. S9a: cantrips; S9b: leveled spells with a slot; S11b: save
// spells.
import type { DamageType } from '../../api/types';
import type { Ability } from './rules';

/** Spells that make attack rolls. */
export type AttackSpellId =
    | 'fire_bolt'
    | 'ray_of_frost'
    | 'bone_chill'
    | 'shocking_grasp'
    | 'thorn_whip'
    | 'eldritch_blast'
    | 'guiding_bolt'
    | 'chromatic_orb'
    | 'inflict_wounds'
    | 'scorching_ray';

/** Spells the target makes a saving throw against. */
export type SaveSpellId = 'sacred_flame' | 'toll_the_dead' | 'fireball';

export type SpellId = AttackSpellId | SaveSpellId;

/** BG3 spell slots go up to level 6 (bg3.wiki, Spells). */
export const MAX_SPELL_SLOT = 6;

export const DICE = ['d4', 'd6', 'd8', 'd10', 'd12'] as const;
export type Die = (typeof DICE)[number];

/** What one cast rolls: `dice` of `die` damage on each of `attackRolls` attack rolls. */
export type SpellRolls = {
    dice: number;
    die: Die;
    attackRolls: number;
};

/** What one growth step adds: dice to each attack roll, attack rolls, or both. */
export type SpellGrowth = {
    dice: number;
    attackRolls: number;
};

/** One damage type a spell can be cast with, and the dice it rolls at its base. */
export type SpellVariant = {
    damageType: DamageType;
    dice: number;
};

export type SpellDefinition = {
    id: SpellId;
    name: string;
    /** 0 for a cantrip; otherwise the lowest slot level it can be cast with. */
    level: number;
    /** The damage type, or the first variant's. */
    damageType: DamageType;
    /** What a cast rolls at its base: character level 1, or its own slot level. */
    base: SpellRolls;
    /**
     * Added per step: each cantrip tier past the first (character level 5,
     * then 10) for a cantrip, or each slot level above its own for a leveled
     * spell.
     */
    growth: SpellGrowth;
    /** Damage types the caster picks from, each with its own base dice; the first is the default. */
    variants?: readonly SpellVariant[];
    /** Present when the target saves against the spell instead of being attacked. */
    save?: SpellSaveRule;
    /** The die against a target at full health, when it differs (Toll the Dead's d8). */
    fullHealthDie?: Die;
    /** Whether Agonising Blast adds Charisma to each attack roll's damage. */
    agonisingBlast: boolean;
    /** What several attack rolls are called on the card, e.g. "beams". */
    rollsName: string;
    /** Melee or ranged spell attack, for display. */
    delivery: 'melee' | 'ranged';
    range: string;
    /** Something the card should point out, e.g. when advantage applies. */
    note?: string;
};

/**
 * One cast in plain numbers: everything compiling it needs. Nothing in it
 * refers back to the catalog, so any spell attack can be written as one.
 */
export type SpellAttack = SpellRolls & {
    name: string;
    damageType: DamageType;
    agonisingBlast: boolean;
};

/**
 * A spell attack typed in by hand (S9c): what one cast rolls, as is. It
 * doesn't grow with level, and takes no catalog-only features (Agonising
 * Blast is for Eldritch Blast).
 */
export type CustomSpell = Omit<SpellAttack, 'agonisingBlast'>;

/** The name a custom spell compiles under when its name is left blank. */
export const CUSTOM_SPELL_NAME = 'Custom spell';

export function customSpellAttack(custom: CustomSpell): SpellAttack {
    return {
        ...custom,
        name: custom.name.trim() || CUSTOM_SPELL_NAME,
        agonisingBlast: false,
    };
}

/** What a successful save does to the damage: halves it, or negates it. */
export const SAVE_OUTCOMES = ['half', 'none'] as const;
export type SaveOutcome = (typeof SAVE_OUTCOMES)[number];

/** Which save a spell forces, and what a success does. */
export type SpellSaveRule = {
    ability: Ability;
    onSuccess: SaveOutcome;
};

/**
 * One cast that the target saves against, in plain numbers (S11c): `dice` of
 * `die` damage, taken in full on a failed `ability` save, and halved or
 * negated on a success. The DC comes from the caster (spellSaveDc).
 */
export type SpellSave = {
    name: string;
    dice: number;
    die: Die;
    damageType: DamageType;
    ability: Ability;
    onSuccess: SaveOutcome;
};

/** A saving-throw spell typed in by hand: what it rolls, as is. */
export type CustomSave = SpellSave;

/** The name a custom save spell compiles under when its name is left blank. */
export const CUSTOM_SAVE_NAME = 'Custom save spell';

export function customSpellSave(custom: CustomSave): SpellSave {
    return { ...custom, name: custom.name.trim() || CUSTOM_SAVE_NAME };
}

const MORE_DICE: SpellGrowth = { dice: 1, attackRolls: 0 };

/** A cantrip with one attack roll of one die, gaining a die per tier. */
function cantrip(
    id: SpellId,
    name: string,
    die: Die,
    damageType: DamageType,
    delivery: SpellDefinition['delivery'],
    range: string,
    changes: Partial<SpellDefinition> = {},
): SpellDefinition {
    return {
        id,
        name,
        damageType,
        level: 0,
        base: { dice: 1, die, attackRolls: 1 },
        growth: MORE_DICE,
        agonisingBlast: false,
        rollsName: 'attack rolls',
        delivery,
        range,
        ...changes,
    };
}

/** A leveled spell: `base` at its own slot level, gaining a die per slot above it. */
function leveled(
    id: SpellId,
    name: string,
    level: number,
    base: SpellRolls,
    damageType: DamageType,
    delivery: SpellDefinition['delivery'],
    range: string,
    changes: Partial<SpellDefinition> = {},
): SpellDefinition {
    return {
        id,
        name,
        level,
        damageType,
        base,
        growth: MORE_DICE,
        agonisingBlast: false,
        rollsName: 'attack rolls',
        delivery,
        range,
        ...changes,
    };
}

export const SPELLS: readonly SpellDefinition[] = [
    cantrip('fire_bolt', 'Fire Bolt', 'd10', 'fire', 'ranged', '18 m'),
    cantrip('ray_of_frost', 'Ray of Frost', 'd8', 'cold', 'ranged', '18 m', {
        note: 'Double damage against a Wet target is not modeled.',
    }),
    cantrip('bone_chill', 'Bone Chill', 'd8', 'necrotic', 'ranged', '18 m'),
    cantrip('shocking_grasp', 'Shocking Grasp', 'd8', 'lightning', 'melee', '1.5 m', {
        note: 'Has advantage against a target in metal armour: set Advantage if yours wears it.',
    }),
    cantrip('thorn_whip', 'Thorn Whip', 'd6', 'piercing', 'melee', '9 m'),
    // A beam per tier instead of a die; each beam is its own attack roll.
    cantrip('eldritch_blast', 'Eldritch Blast', 'd10', 'force', 'ranged', '18 m', {
        growth: { dice: 0, attackRolls: 1 },
        agonisingBlast: true,
        rollsName: 'beams',
    }),
    leveled('guiding_bolt', 'Guiding Bolt', 1, { dice: 4, die: 'd6', attackRolls: 1 }, 'radiant', 'ranged', '18 m', {
        note: 'On a hit, the next attack against the target has advantage: not modeled.',
    }),
    leveled('chromatic_orb', 'Chromatic Orb', 1, { dice: 3, die: 'd8', attackRolls: 1 }, 'thunder', 'ranged', '18 m', {
        variants: [
            { damageType: 'thunder', dice: 3 },
            { damageType: 'acid', dice: 2 },
            { damageType: 'cold', dice: 2 },
            { damageType: 'fire', dice: 2 },
            { damageType: 'lightning', dice: 2 },
            { damageType: 'poison', dice: 2 },
        ],
        note: 'The 2d8 types also leave a surface: not modeled.',
    }),
    leveled('inflict_wounds', 'Inflict Wounds', 1, { dice: 3, die: 'd10', attackRolls: 1 }, 'necrotic', 'melee', '1.5 m'),
    // A ray per slot instead of a die; each ray is its own attack roll.
    leveled('scorching_ray', 'Scorching Ray', 2, { dice: 2, die: 'd6', attackRolls: 3 }, 'fire', 'ranged', '18 m', {
        growth: { dice: 0, attackRolls: 1 },
        rollsName: 'rays',
    }),
    // Save cantrips: no damage on a success.
    cantrip('sacred_flame', 'Sacred Flame', 'd8', 'radiant', 'ranged', '18 m', {
        save: { ability: 'dexterity', onSuccess: 'none' },
    }),
    cantrip('toll_the_dead', 'Toll the Dead', 'd12', 'necrotic', 'ranged', '18 m', {
        save: { ability: 'wisdom', onSuccess: 'none' },
        fullHealthDie: 'd8',
        note: 'd12s against a hurt target, d8s at full health: set under Target.',
    }),
    leveled('fireball', 'Fireball', 3, { dice: 8, die: 'd6', attackRolls: 1 }, 'fire', 'ranged', '18 m', {
        save: { ability: 'dexterity', onSuccess: 'half' },
        note: 'Hits everything in a 4 m radius: one target is simulated.',
    }),
];

export const SPELL_IDS: readonly SpellId[] = SPELLS.map((spell) => spell.id);

export const SAVE_SPELL_IDS: readonly SaveSpellId[] = SPELLS.filter((spell) => spell.save).map(
    (spell) => spell.id as SaveSpellId,
);

export function isSaveSpellId(id: string): id is SaveSpellId {
    return (SAVE_SPELL_IDS as readonly string[]).includes(id);
}

export const DEFAULT_SPELL: SpellId = 'fire_bolt';

export function spellById(id: string): SpellDefinition {
    const spell = SPELLS.find((s) => s.id === id);
    if (spell === undefined) {
        throw new RangeError(`Unknown spell: ${id}`);
    }
    return spell;
}

/** BG3: cantrips gain a die (Eldritch Blast a beam) at character level 5 and 10. */
export function cantripTier(characterLevel: number): number {
    return 1 + (characterLevel >= 5 ? 1 : 0) + (characterLevel >= 10 ? 1 : 0);
}

/** `rolls` after `steps` growth steps. */
export function grow(rolls: SpellRolls, growth: SpellGrowth, steps: number): SpellRolls {
    return {
        dice: rolls.dice + growth.dice * steps,
        die: rolls.die,
        attackRolls: rolls.attackRolls + growth.attackRolls * steps,
    };
}

/** What a cast picks beyond the spell: its slot level, and a damage type for spells with variants. */
export type SpellChoices = {
    /** A leveled spell's slot, from its level to 6; its own level when absent. Cantrips take none. */
    slot?: number;
    /** One of the spell's variants; the first when absent. */
    damageType?: DamageType;
};

/** The variant a cast uses, or null for a spell without variants. */
export function spellVariant(spell: SpellDefinition, damageType?: DamageType): SpellVariant | null {
    if (spell.variants === undefined) {
        if (damageType !== undefined) {
            throw new RangeError(`${spell.name} has no damage type to choose`);
        }
        return null;
    }
    const variant = damageType === undefined ? spell.variants[0] : spell.variants.find((v) => v.damageType === damageType);
    if (variant === undefined) {
        throw new RangeError(`${spell.name} can't deal ${damageType} damage`);
    }
    return variant;
}

/** The growth steps of a cast: cantrip tiers past the first, or slot levels above the spell's own. */
function growthSteps(spell: SpellDefinition, characterLevel: number, slot: number | undefined): number {
    if (spell.level === 0) {
        if (slot !== undefined) {
            throw new RangeError(`${spell.name} is a cantrip: it takes no spell slot`);
        }
        return cantripTier(characterLevel) - 1;
    }
    const cast = slot ?? spell.level;
    if (!Number.isInteger(cast) || cast < spell.level || cast > MAX_SPELL_SLOT) {
        throw new RangeError(`${spell.name} needs a slot from level ${spell.level} to ${MAX_SPELL_SLOT}, not ${cast}`);
    }
    return cast - spell.level;
}

/** What the target is like, where a spell cares: Toll the Dead rolls d8s at full health. */
export type SpellTarget = {
    /** The target is missing hit points. */
    hurt: boolean;
};

export const HURT_TARGET: SpellTarget = { hurt: true };

/**
 * A cast's rolls and damage type: the variant, the target's health, then the
 * growth. Throws on a slot out of range or an unknown damage type.
 */
export function spellRollsAt(
    spell: SpellDefinition,
    characterLevel: number,
    choices: SpellChoices,
    target: SpellTarget,
): SpellRolls & { damageType: DamageType } {
    const variant = spellVariant(spell, choices.damageType);
    const die = !target.hurt && spell.fullHealthDie !== undefined ? spell.fullHealthDie : spell.base.die;
    const base = { ...spell.base, dice: variant?.dice ?? spell.base.dice, die };
    return {
        damageType: variant?.damageType ?? spell.damageType,
        ...grow(base, spell.growth, growthSteps(spell, characterLevel, choices.slot)),
    };
}

/** What one cast of `spell` rolls at a character level (and slot, and damage type), in plain numbers. */
export function spellAttackAt(
    spell: SpellDefinition,
    characterLevel: number,
    choices: SpellChoices = {},
    target: SpellTarget = HURT_TARGET,
): SpellAttack {
    if (spell.save !== undefined) {
        throw new RangeError(`${spell.name} makes the target save: it has no attack roll`);
    }
    return {
        name: spell.name,
        agonisingBlast: spell.agonisingBlast,
        ...spellRollsAt(spell, characterLevel, choices, target),
    };
}

/** What the target saves against when `spell` is cast, in plain numbers (S11b). */
export function spellSaveAt(
    spell: SpellDefinition,
    characterLevel: number,
    choices: SpellChoices,
    target: SpellTarget,
): SpellSave {
    if (spell.save === undefined) {
        throw new RangeError(`${spell.name} makes an attack roll: the target doesn't save`);
    }
    const { dice, die, damageType } = spellRollsAt(spell, characterLevel, choices, target);
    return { name: spell.name, dice, die, damageType, ...spell.save };
}
