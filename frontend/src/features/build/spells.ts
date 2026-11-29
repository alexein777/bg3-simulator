// Spells a turn can cast, from bg3.wiki (accessed 2026-11-09; see
// docs/mechanics.md, "Spells"). Every catalog entry is data in one shape: what
// a cast rolls at its base, and what each growth step adds. spellAttackAt turns
// an entry into a SpellAttack, plain numbers that compile.ts compiles without
// knowing which spell it is. S9a: cantrips that make a spell attack roll.
import type { DamageType } from '../../api/types';
import type { Ability } from './rules';

export type SpellId =
    | 'fire_bolt'
    | 'ray_of_frost'
    | 'bone_chill'
    | 'shocking_grasp'
    | 'thorn_whip'
    | 'eldritch_blast';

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

export type SpellDefinition = {
    id: SpellId;
    name: string;
    damageType: DamageType;
    /** What a cast rolls at character level 1. */
    base: SpellRolls;
    /** Added at each cantrip tier past the first: character level 5, then 10. */
    perCantripTier: SpellGrowth;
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
        base: { dice: 1, die, attackRolls: 1 },
        perCantripTier: MORE_DICE,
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
        perCantripTier: { dice: 0, attackRolls: 1 },
        agonisingBlast: true,
        rollsName: 'beams',
    }),
];

export const SPELL_IDS: readonly SpellId[] = SPELLS.map((spell) => spell.id);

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

/** What one cast of `spell` rolls at a character level, in plain numbers. */
export function spellAttackAt(spell: SpellDefinition, characterLevel: number): SpellAttack {
    return {
        name: spell.name,
        damageType: spell.damageType,
        agonisingBlast: spell.agonisingBlast,
        ...grow(spell.base, spell.perCantripTier, cantripTier(characterLevel) - 1),
    };
}
