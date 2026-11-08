// Character rules the build compiler needs. Sources and evidence classes are in
// docs/mechanics.md ("UI build rules").

export const MIN_LEVEL = 1;
export const MAX_LEVEL = 12;
// 8 is the lowest score at BG3 character creation. It also keeps a negative
// modifier at -1, so weapon damage (at least 1d4) can never go below zero.
export const MIN_ABILITY_SCORE = 8;
export const MAX_ABILITY_SCORE = 30;
export const MAX_SNEAK_ATTACK_DICE = 6;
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
