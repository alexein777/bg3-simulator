// The build: what a user describes in BG3 terms (character, equipment, turn).
// Every change goes through a pure transition below. compile.ts turns a build
// into an API request, and validate.ts reports what blocks a run.
import type { DamageType, RollMode } from '../../api/types';
import { TARGET_DAMAGE_TYPES, type Ability } from './rules';
import {
    CUSTOM_SPELL_NAME,
    DEFAULT_SPELL,
    spellAttackAt,
    spellById,
    type CustomSpell,
    type SpellId,
} from './spells';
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
    /** Spell attacks crit on a roll one lower (BG3; stacks with other crit-range effects). */
    spellSniper: boolean;
};

/** BG3 spellcasting abilities: Wizard INT; Cleric, Druid, Ranger WIS; Bard, Paladin, Sorcerer, Warlock CHA. */
export const SPELLCASTING_ABILITIES = ['intelligence', 'wisdom', 'charisma'] as const;

export type SpellcastingAbility = (typeof SPELLCASTING_ABILITIES)[number];

/** Weapon attacks use only STR and DEX; spells use the spellcasting ability. */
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
    /** Spell attack = d20 + this modifier + proficiency. */
    spellcastingAbility: SpellcastingAbility;
    /** Warlock 2 invocation: Eldritch Blast beams add the Charisma modifier, unless negative. */
    agonisingBlast: boolean;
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

/** A weapon attack with one hand. */
export type WeaponAttack = {
    id: string;
    kind: 'weapon';
    hand: Hand;
    rollMode: RollMode;
};

/** What a spell card's select can pick: a catalog spell, or a custom spell attack. */
export const CUSTOM_SPELL = 'custom';
export type SpellChoice = SpellId | typeof CUSTOM_SPELL;

/** A spell cast: it takes a whole action. */
export type SpellCast =
    | { id: string; kind: 'spell'; spellId: SpellId; rollMode: RollMode }
    | { id: string; kind: 'spell'; spellId: typeof CUSTOM_SPELL; custom: CustomSpell; rollMode: RollMode };

export type PlannedAttack = WeaponAttack | SpellCast;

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

export function isWeaponAttack(attack: PlannedAttack): attack is WeaponAttack {
    return attack.kind === 'weapon';
}

/**
 * The turn's action economy. Actions are counted in attacks: an Attack action
 * holds `attacksPerAction` weapon attacks (Extra Attack), and a spell takes a
 * whole action, i.e. that many. That count is exact (S8):
 * m + a·c ≤ a·A exactly when ⌈m/a⌉ + c ≤ A.
 */
export type TurnResources = {
    /** Actions this turn: 1, or 2 with Action Surge. */
    actions: number;
    /** Actions started: each spell takes one, and weapon attacks fill Attack actions. */
    usedActions: number;
    /** Attacks still open in an Attack action already started. */
    extraAttacksLeft: number;
    /** Actions counted in attacks: actions x attacks per action. */
    actionAttacks: number;
    /** Main-hand attacks, plus attacks per action for every spell. */
    usedActionAttacks: number;
    mainHandAttacks: number;
    spells: number;
    bonusActions: number;
    usedBonusActions: number;
};

export function turnResources(build: Build): TurnResources {
    const actions = build.turn.actionSurge ? 2 : 1;
    const perAction = build.character.attacksPerAction;
    const weapons = build.turn.attacks.filter(isWeaponAttack);
    const mainHandAttacks = weapons.filter((a) => a.hand === 'main').length;
    const spells = build.turn.attacks.length - weapons.length;
    const usedActionAttacks = mainHandAttacks + perAction * spells;
    const usedActions = Math.ceil(usedActionAttacks / perAction);
    return {
        actions,
        usedActions,
        extraAttacksLeft: usedActions * perAction - usedActionAttacks,
        actionAttacks: actions * perAction,
        usedActionAttacks,
        mainHandAttacks,
        spells,
        bonusActions: build.character.fastHands ? 2 : 1,
        usedBonusActions: weapons.length - mainHandAttacks,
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

/** A spell needs a whole action that no attack has started. */
export function canAddSpell(build: Build): boolean {
    const resources = turnResources(build);
    return resources.usedActionAttacks + build.character.attacksPerAction <= resources.actionAttacks;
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
    return withAttacks(build, [
        ...attacks,
        { id: nextAttackId(attacks), kind: 'weapon', hand, rollMode: lastRollMode(attacks) },
    ]);
}

function lastRollMode(attacks: PlannedAttack[]): RollMode {
    return attacks.length > 0 ? attacks[attacks.length - 1].rollMode : 'normal';
}

/**
 * Append a spell: the same one as the last spell planned (custom numbers
 * included), or the default cantrip. Like addAttack it copies the last roll
 * mode, and the caller checks canAddSpell.
 */
export function addSpell(build: Build): Build {
    const { attacks } = build.turn;
    const spells = attacks.filter((a): a is SpellCast => a.kind === 'spell');
    const last = spells.length > 0 ? spells[spells.length - 1] : null;
    const id = nextAttackId(attacks);
    const rollMode = lastRollMode(attacks);
    const cast: SpellCast =
        last?.spellId === CUSTOM_SPELL
            ? { id, kind: 'spell', spellId: CUSTOM_SPELL, custom: { ...last.custom }, rollMode }
            : { id, kind: 'spell', spellId: last?.spellId ?? DEFAULT_SPELL, rollMode };
    return withAttacks(build, [...attacks, cast]);
}

/**
 * Change which spell a planned cast is (no-op for weapon attacks). Picking
 * custom starts from what the cast rolled before, at the character's level;
 * picking a catalog spell drops any custom numbers.
 */
export function setSpell(build: Build, id: string, choice: SpellChoice): Build {
    if (choice !== CUSTOM_SPELL) {
        spellById(choice);
    }
    return withAttacks(
        build,
        build.turn.attacks.map((a): PlannedAttack => {
            if (a.id !== id || a.kind !== 'spell' || a.spellId === choice) {
                return a;
            }
            const { rollMode } = a;
            if (choice !== CUSTOM_SPELL) {
                return { id, kind: 'spell', spellId: choice, rollMode };
            }
            const { agonisingBlast: _, ...rolls } = spellAttackAt(spellById(a.spellId), build.character.level);
            return { id, kind: 'spell', spellId: CUSTOM_SPELL, custom: { ...rolls, name: CUSTOM_SPELL_NAME }, rollMode };
        }),
    );
}

/** Edit a custom spell attack's numbers (no-op for anything else). */
export function updateCustomSpell(build: Build, id: string, changes: Partial<CustomSpell>): Build {
    return withAttacks(
        build,
        build.turn.attacks.map((a) =>
            a.id === id && a.kind === 'spell' && a.spellId === CUSTOM_SPELL
                ? { ...a, custom: { ...a.custom, ...changes } }
                : a,
        ),
    );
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
