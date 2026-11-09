// The build: what a user describes in BG3 terms (character, equipment, turn).
// Every change goes through a pure transition below. compile.ts turns a build
// into an API request, and validate.ts reports what blocks a run.
import type { DamageType, RollMode } from '../../api/types';
import { TARGET_DAMAGE_TYPES, type Ability } from './rules';
import { weaponById } from './weapons';

export const FIGHTING_STYLES = [
    'none',
    'archery',
    'dueling',
    'great_weapon_fighting',
    'two_weapon_fighting',
] as const;

export type FightingStyle = (typeof FIGHTING_STYLES)[number];

export type Feats = {
    savageAttacker: boolean;
    /** Great Weapon Master's "All In": -5 to hit, +10 damage. */
    greatWeaponMaster: boolean;
    /** Sharpshooter's "All In": -5 to hit, +10 damage. */
    sharpshooter: boolean;
    dualWielder: boolean;
};

/** Weapon attacks use only STR and DEX; the other scores are kept for later features. */
export type AbilityScores = Record<Ability, number>;

export type Character = {
    name: string;
    level: number;
    abilities: AbilityScores;
    halflingLuck: boolean;
    /** Number of d6; 0 means no Sneak Attack. */
    sneakAttackDice: number;
    /** 1 normally, 2 with Extra Attack, 3 with Improved Extra Attack. */
    attacksPerAction: number;
    /** Lowest natural roll that crits: 20, or 19 with Improved Critical Hit. */
    critThreshold: number;
    fastHands: boolean;
    fightingStyle: FightingStyle;
    feats: Feats;
};

export type ExtraDamage = {
    dice: string;
    damageType: DamageType;
};

export type WeaponSlot = {
    weaponId: string;
    enchantment: number;
    extraDamage: ExtraDamage[];
};

export type OffHand =
    | { kind: 'empty' }
    | { kind: 'shield' }
    | { kind: 'weapon'; weapon: WeaponSlot };

export type Hand = 'main' | 'off';

export type PlannedAttack = {
    id: string;
    hand: Hand;
    rollMode: RollMode;
};

export type Turn = {
    attacks: PlannedAttack[];
    actionSurge: boolean;
    blessed: boolean;
};

export type Build = {
    character: Character;
    mainHand: WeaponSlot;
    offHand: OffHand;
    turn: Turn;
};

/** BG3: resistant takes half (rounded down), vulnerable double, immune none. */
export const DEFENSES = ['resistant', 'vulnerable', 'immune'] as const;

export type Defense = (typeof DEFENSES)[number];

export type TargetDefense = {
    damageType: DamageType;
    defense: Defense;
};

/** The situation a build is tested in. */
export type Scenario = {
    targetAc: number;
    /** Lets Sneak Attack trigger without advantage. */
    allyNextToTarget: boolean;
    /** At most one per damage type, in the order the user added them. */
    defenses: TargetDefense[];
};

export type RunSettings = {
    iterations: number;
    /** Text as typed. Blank means unseeded. */
    seed: string;
};

export const ITERATION_PRESETS = [
    { value: 1_000, label: 'Quick (1,000 turns)' },
    { value: 10_000, label: 'Standard (10,000 turns)' },
    { value: 100_000, label: 'Precise (100,000 turns)' },
] as const;

export const DEFAULT_SCENARIO: Scenario = { targetAc: 16, allyNextToTarget: true, defenses: [] };
export const DEFAULT_RUN_SETTINGS: RunSettings = { iterations: 10_000, seed: '42' };

// --- Derived values ----------------------------------------------------------

export function offHandWeapon(build: Build): WeaponSlot | null {
    return build.offHand.kind === 'weapon' ? build.offHand.weapon : null;
}

export function weaponSlotFor(build: Build, hand: Hand): WeaponSlot | null {
    return hand === 'main' ? build.mainHand : offHandWeapon(build);
}

export type TurnResources = {
    /** Attacks the Attack action(s) allow: actions x attacks per action. */
    actionAttacks: number;
    usedActionAttacks: number;
    bonusActions: number;
    usedBonusActions: number;
};

export function turnResources(build: Build): TurnResources {
    const actions = build.turn.actionSurge ? 2 : 1;
    const count = (hand: Hand) => build.turn.attacks.filter((a) => a.hand === hand).length;
    return {
        actionAttacks: actions * build.character.attacksPerAction,
        usedActionAttacks: count('main'),
        bonusActions: build.character.fastHands ? 2 : 1,
        usedBonusActions: count('off'),
    };
}

export function canAddAttack(build: Build, hand: Hand): boolean {
    const resources = turnResources(build);
    if (hand === 'main') {
        return resources.usedActionAttacks < resources.actionAttacks;
    }
    return (
        offHandWeapon(build) !== null && resources.usedBonusActions < resources.bonusActions
    );
}

// --- Transitions (pure: each returns a new build) -----------------------------

export function updateCharacter(build: Build, changes: Partial<Character>): Build {
    return { ...build, character: { ...build.character, ...changes } };
}

export function updateAbilities(build: Build, changes: Partial<AbilityScores>): Build {
    return updateCharacter(build, { abilities: { ...build.character.abilities, ...changes } });
}

export function updateFeats(build: Build, changes: Partial<Feats>): Build {
    return updateCharacter(build, { feats: { ...build.character.feats, ...changes } });
}

/** Equip a main-hand weapon. A two-handed weapon empties the off hand. */
export function equipMainHand(build: Build, weaponId: string): Build {
    const mainHand = { ...build.mainHand, weaponId };
    const offHand: OffHand = weaponById(weaponId).twoHanded ? { kind: 'empty' } : build.offHand;
    return { ...build, mainHand, offHand };
}

export function updateMainHand(build: Build, changes: Partial<WeaponSlot>): Build {
    return { ...build, mainHand: { ...build.mainHand, ...changes } };
}

export function setOffHand(build: Build, offHand: OffHand): Build {
    return { ...build, offHand };
}

/**
 * Put nothing, a shield or a weapon (by id) in the off hand. Swapping one
 * weapon for another keeps its enchantment and extra damage.
 */
export function equipOffHand(build: Build, choice: string): Build {
    if (choice === 'empty' || choice === 'shield') {
        return setOffHand(build, { kind: choice });
    }
    weaponById(choice);
    const current = offHandWeapon(build);
    const weapon: WeaponSlot = current
        ? { ...current, weaponId: choice }
        : { weaponId: choice, enchantment: 0, extraDamage: [] };
    return setOffHand(build, { kind: 'weapon', weapon });
}

/** Change the off-hand weapon's enchantment or extra damage (no-op without one). */
export function updateOffHandWeapon(build: Build, changes: Partial<WeaponSlot>): Build {
    const current = offHandWeapon(build);
    return current ? setOffHand(build, { kind: 'weapon', weapon: { ...current, ...changes } }) : build;
}

export function updateTurn(build: Build, changes: Partial<Omit<Turn, 'attacks'>>): Build {
    return { ...build, turn: { ...build.turn, ...changes } };
}

function withAttacks(build: Build, attacks: PlannedAttack[]): Build {
    return { ...build, turn: { ...build.turn, attacks } };
}

function nextAttackId(attacks: PlannedAttack[]): string {
    const numbers = attacks.map((a) => Number(a.id.replace('attack-', ''))).filter(Number.isFinite);
    return `attack-${Math.max(0, ...numbers) + 1}`;
}

/**
 * Append an attack with the given hand. It copies the roll mode of the last
 * attack, so "advantage on everything" stays true as attacks are added. The
 * caller checks canAddAttack; validate.ts reports a plan that is over budget.
 */
export function addAttack(build: Build, hand: Hand): Build {
    const { attacks } = build.turn;
    const rollMode = attacks.length > 0 ? attacks[attacks.length - 1].rollMode : 'normal';
    return withAttacks(build, [...attacks, { id: nextAttackId(attacks), hand, rollMode }]);
}

export function removeAttack(build: Build, id: string): Build {
    return withAttacks(
        build,
        build.turn.attacks.filter((a) => a.id !== id),
    );
}

/** Move an attack one place earlier (-1) or later (+1). Out-of-range moves do nothing. */
export function moveAttack(build: Build, id: string, offset: -1 | 1): Build {
    const attacks = [...build.turn.attacks];
    const from = attacks.findIndex((a) => a.id === id);
    const to = from + offset;
    if (from < 0 || to < 0 || to >= attacks.length) {
        return build;
    }
    [attacks[from], attacks[to]] = [attacks[to], attacks[from]];
    return withAttacks(build, attacks);
}

export function setRollMode(build: Build, id: string, rollMode: RollMode): Build {
    return withAttacks(
        build,
        build.turn.attacks.map((a) => (a.id === id ? { ...a, rollMode } : a)),
    );
}

export function setAllRollModes(build: Build, rollMode: RollMode): Build {
    return withAttacks(
        build,
        build.turn.attacks.map((a) => ({ ...a, rollMode })),
    );
}

/** Add main-hand attacks, then off-hand attacks, until no resource is left. */
export function fillTurn(build: Build): Build {
    let filled = build;
    for (const hand of ['main', 'off'] as const) {
        while (canAddAttack(filled, hand)) {
            filled = addAttack(filled, hand);
        }
    }
    return filled;
}

// --- Target defenses (pure: each returns a new scenario) ----------------------

/** The first damage type the target has no defense against yet, or null. */
export function nextUndefendedType(defenses: readonly TargetDefense[]): DamageType | null {
    return TARGET_DAMAGE_TYPES.find((type) => !defenses.some((d) => d.damageType === type)) ?? null;
}

/** Add a resistance to the next undefended damage type (no-op once all have one). */
export function addDefense(scenario: Scenario): Scenario {
    const damageType = nextUndefendedType(scenario.defenses);
    return damageType === null
        ? scenario
        : { ...scenario, defenses: [...scenario.defenses, { damageType, defense: 'resistant' }] };
}

/**
 * Change one defense. Picking a damage type another row already has swaps the
 * two rows' types, so each type keeps at most one defense.
 */
export function updateDefense(
    scenario: Scenario,
    index: number,
    changes: Partial<TargetDefense>,
): Scenario {
    const current = scenario.defenses[index];
    if (current === undefined) {
        return scenario;
    }
    const damageType = changes.damageType ?? current.damageType;
    return {
        ...scenario,
        defenses: scenario.defenses.map((d, i) => {
            if (i === index) {
                return { ...d, ...changes };
            }
            return d.damageType === damageType ? { ...d, damageType: current.damageType } : d;
        }),
    };
}

export function removeDefense(scenario: Scenario, index: number): Scenario {
    return { ...scenario, defenses: scenario.defenses.filter((_, i) => i !== index) };
}
