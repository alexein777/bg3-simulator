// Example builds to start from. The rogue and fighter mirror the notebook's
// level 4 profiles (notebooks/rogue_vs_fighter.ipynb).
import { NO_BONUSES, type Build, type Character } from './model';

/** A blank character; also the defaults for fields an older saved build lacks. */
export const BASE_CHARACTER: Character = {
    name: '',
    level: 4,
    abilities: {
        strength: 10,
        dexterity: 10,
        constitution: 10,
        intelligence: 10,
        wisdom: 10,
        charisma: 10,
    },
    halflingLuck: false,
    sneakAttackDice: 0,
    attacksPerAction: 1,
    critThreshold: 20,
    fastHands: false,
    fightingStyle: 'none',
    feats: {
        savageAttacker: false,
        greatWeaponMaster: false,
        sharpshooter: false,
        dualWielder: false,
        spellSniper: false,
    },
    // BG3's default for characters without a spellcasting class.
    spellcastingAbility: 'intelligence',
    agonisingBlast: false,
};

export type Preset = {
    id: string;
    label: string;
    description: string;
    build: Build;
};

export const THIEF_ROGUE: Preset = {
    id: 'thief-rogue-4',
    label: 'Thief Rogue 4',
    description: 'Two +1 daggers, Sneak Attack 2d6, Fast Hands for a second off-hand attack.',
    build: {
        character: {
            ...BASE_CHARACTER,
            name: 'Thief Rogue 4',
            abilities: {
                strength: 8,
                dexterity: 18,
                constitution: 14,
                intelligence: 10,
                wisdom: 12,
                charisma: 10,
            },
            sneakAttackDice: 2,
            fastHands: true,
        },
        mainHand: { weaponId: 'dagger', enchantment: 1, extraDamage: [] },
        offHand: { kind: 'weapon', weapon: { weaponId: 'dagger', enchantment: 1, extraDamage: [] } },
        bonuses: NO_BONUSES,
        turn: {
            attacks: [
                { id: 'attack-1', kind: 'weapon', hand: 'main', rollMode: 'normal' },
                { id: 'attack-2', kind: 'weapon', hand: 'off', rollMode: 'normal' },
                { id: 'attack-3', kind: 'weapon', hand: 'off', rollMode: 'normal' },
            ],
            actionSurge: false,
            blessed: false,
            mark: 'none',
        },
    },
};

export const CHAMPION_FIGHTER: Preset = {
    id: 'champion-fighter-4',
    label: 'Champion Fighter 4',
    description: '+1 greataxe, Great Weapon Fighting, Savage Attacker, crits on 19–20.',
    build: {
        character: {
            ...BASE_CHARACTER,
            name: 'Champion Fighter 4',
            abilities: {
                strength: 20,
                dexterity: 12,
                constitution: 16,
                intelligence: 8,
                wisdom: 10,
                charisma: 10,
            },
            critThreshold: 19,
            fightingStyle: 'great_weapon_fighting',
            feats: { ...BASE_CHARACTER.feats, savageAttacker: true },
        },
        mainHand: { weaponId: 'greataxe', enchantment: 1, extraDamage: [] },
        offHand: { kind: 'empty' },
        bonuses: NO_BONUSES,
        turn: {
            attacks: [{ id: 'attack-1', kind: 'weapon', hand: 'main', rollMode: 'normal' }],
            actionSurge: false,
            blessed: false,
            mark: 'none',
        },
    },
};

export const AGONISING_WARLOCK: Preset = {
    id: 'agonising-warlock-5',
    label: 'Agonising Warlock 5',
    description: 'Eldritch Blast with Agonising Blast: two beams of 1d10 + 4 force, +7 to hit.',
    build: {
        character: {
            ...BASE_CHARACTER,
            name: 'Agonising Warlock 5',
            level: 5,
            abilities: {
                strength: 8,
                dexterity: 14,
                constitution: 14,
                intelligence: 10,
                wisdom: 12,
                charisma: 18,
            },
            spellcastingAbility: 'charisma',
            agonisingBlast: true,
        },
        mainHand: { weaponId: 'quarterstaff', enchantment: 0, extraDamage: [] },
        offHand: { kind: 'empty' },
        bonuses: NO_BONUSES,
        turn: {
            attacks: [{ id: 'attack-1', kind: 'spell', spellId: 'eldritch_blast', rollMode: 'normal' }],
            actionSurge: false,
            blessed: false,
            mark: 'none',
        },
    },
};

export const PRESETS: readonly Preset[] = [THIEF_ROGUE, CHAMPION_FIGHTER, AGONISING_WARLOCK];
