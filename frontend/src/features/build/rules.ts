// Character rules the build compiler needs. Sources and evidence classes are in
// docs/rules/mechanics.md ("UI build rules").
import type { DamageType } from '../../api/types';

export const MIN_LEVEL = 1;
export const MAX_LEVEL = 12;
// 8 is the lowest score at BG3 character creation. It also keeps a negative
// modifier at -1, so weapon damage (at least 1d4) can never go below zero.
export const MIN_ABILITY_SCORE = 8;
export const MAX_ABILITY_SCORE = 30;
export const MAX_NAME_LENGTH = 60;
export const MAX_SNEAK_ATTACK_DICE = 6;
export const MAX_ATTACKS_PER_ACTION = 3;
/**
 * The lowest natural roll that crits. BG3's crit-range effects lower it and
 * stack, with no stated floor; the UI goes down to 10 (product owner,
 * 2026-12-07).
 */
export const MIN_CRIT_THRESHOLD = 10;
export const MAX_CRIT_THRESHOLD = 20;
/** From a natural 20 down to MIN_CRIT_THRESHOLD. */
export const CRIT_THRESHOLDS: readonly number[] = Array.from(
    { length: MAX_CRIT_THRESHOLD - MIN_CRIT_THRESHOLD + 1 },
    (_, i) => MAX_CRIT_THRESHOLD - i,
);
export const MAX_ENCHANTMENT = 3;
// Custom spell attacks (S9c). BG3's largest within level 12 (bg3.wiki, accessed
// 2026-11-11): Inflict Wounds at slot 6 rolls 8d10 (3d10, +1d10 per slot above
// 1st), and Scorching Ray at slot 6 makes 7 attack rolls (3, +1 per slot above
// 2nd). The API allows up to 20 attack rolls per step.
export const MAX_SPELL_DICE = 20;
export const MAX_SPELL_ATTACK_ROLLS = 10;

/**
 * The highest spell slot level a full caster has at a character level: level-N
 * slots arrive at level 2N - 1 (bg3.wiki, Spells, the "Spell slots" table).
 * Pact Magic and multiclassing differ, so the UI only hints with it.
 */
export function fullCasterMaxSlot(characterLevel: number): number {
    return Math.min(6, Math.ceil(characterLevel / 2));
}
/** The dice a bonus or extra damage can roll (S12): BG3's dice from d4 up. */
export const BONUS_DICE = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20'] as const;
export type BonusDie = (typeof BONUS_DICE)[number];
/** The most dice, and the largest flat amount, one bonus row can add (S12). */
export const MAX_BONUS_DICE = 20;
export const MAX_BONUS_FLAT = 20;
/** The most rows in one list of bonuses, so a click's cost stays bounded like every other input. */
export const MAX_BONUS_ROWS = 10;
export const EXTRA_DAMAGE_TYPES: readonly DamageType[] = [
    'fire',
    'cold',
    'lightning',
    'thunder',
    'poison',
    'acid',
    'force',
    'necrotic',
    'radiant',
    'psychic',
    'slashing',
    'piercing',
    'bludgeoning',
];
/** Damage types a target can resist, be vulnerable to or be immune to, physical first. */
export const TARGET_DAMAGE_TYPES: readonly DamageType[] = [
    'slashing',
    'piercing',
    'bludgeoning',
    'fire',
    'cold',
    'lightning',
    'thunder',
    'poison',
    'acid',
    'force',
    'necrotic',
    'radiant',
    'psychic',
];
// A target's whole bonus to one saving throw: the API's bounds, generous for
// BG3 creatures.
export const MIN_SAVE_BONUS = -10;
export const MAX_SAVE_BONUS = 30;
// Project rule (product owner, 2026-11-08): targets go up to AC 36.
export const MIN_TARGET_AC = 1;
export const MAX_TARGET_AC = 36;

export const ABILITIES = [
    'strength',
    'dexterity',
    'constitution',
    'intelligence',
    'wisdom',
    'charisma',
] as const;

export type Ability = (typeof ABILITIES)[number];

export const ABILITY_NAMES: Record<Ability, string> = {
    strength: 'Strength',
    dexterity: 'Dexterity',
    constitution: 'Constitution',
    intelligence: 'Intelligence',
    wisdom: 'Wisdom',
    charisma: 'Charisma',
};

export function abilityModifier(score: number): number {
    return Math.floor((score - 10) / 2);
}

/** Proficiency bonus by total character level: +2 at 1-4, +3 at 5-8, +4 at 9-12. */
export function proficiencyBonus(level: number): number {
    if (!Number.isInteger(level) || level < MIN_LEVEL || level > MAX_LEVEL) {
        throw new RangeError(`Level must be an integer from ${MIN_LEVEL} to ${MAX_LEVEL}`);
    }
    return Math.ceil(level / 4) + 1;
}

/** "+4", "+0", "−1" (with a real minus sign, as BG3 shows it). */
export function formatModifier(value: number): string {
    return value < 0 ? `−${Math.abs(value)}` : `+${value}`;
}

/** Rogue level range that gives `dice` Sneak Attack dice, e.g. 2 -> "Rogue 3–4". */
export function sneakAttackLevels(dice: number): string {
    return `Rogue ${dice * 2 - 1}–${dice * 2}`;
}
