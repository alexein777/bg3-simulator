// What the page keeps in localStorage: the editor's build, target and run
// settings, the pinned build A, and the user's named builds.
//
// Everything read back is untrusted. It is validated against the values the
// editor itself can produce, so a bad save can't crash the page. A field that
// an older save doesn't have yet gets its default, so adding fields to the
// model keeps old saves readable; any other change to the stored shape needs
// STORAGE_VERSION bumped and a migration. Data that can't be read is never
// dropped silently: the original text is copied to UNREADABLE_KEY first.
import type { DamageType, RollMode } from '../../api/types';
import {
    CUSTOM_SAVE,
    CUSTOM_SPELL,
    DEFAULT_RUN_SETTINGS,
    DEFAULT_SCENARIO,
    DEFENSES,
    FIGHTING_STYLES,
    ITERATION_PRESETS,
    MARKS,
    NO_BONUSES,
    SPELLCASTING_ABILITIES,
    type AbilityScores,
    type AttackBonuses,
    type AttackRollBonus,
    type BonusRoll,
    type Bonuses,
    type Build,
    type Character,
    type ExtraDamage,
    type Feats,
    type OffHand,
    type PlannedAttack,
    type RunSettings,
    type SaveBonuses,
    type SaveDcBonus,
    type Scenario,
    type CatalogSpellCast,
    type SpellAttackCast,
    type TargetDefense,
    type Turn,
    type WeaponSlot,
} from './model';
import { BASE_CHARACTER } from './presets';
import {
    ABILITIES,
    BONUS_DICE,
    EXTRA_DAMAGE_TYPES,
    MAX_ABILITY_SCORE,
    MAX_ATTACKS_PER_ACTION,
    MAX_BONUS_DICE,
    MAX_BONUS_FLAT,
    MAX_BONUS_ROWS,
    MAX_CRIT_THRESHOLD,
    MAX_ENCHANTMENT,
    MAX_LEVEL,
    MAX_NAME_LENGTH,
    MAX_SAVE_BONUS,
    MAX_SNEAK_ATTACK_DICE,
    MAX_SPELL_ATTACK_ROLLS,
    MAX_SPELL_DICE,
    MAX_TARGET_AC,
    MIN_ABILITY_SCORE,
    MIN_CRIT_THRESHOLD,
    MIN_LEVEL,
    MIN_SAVE_BONUS,
    MIN_TARGET_AC,
    TARGET_DAMAGE_TYPES,
    type Ability,
} from './rules';
import {
    DICE,
    MAX_SPELL_SLOT,
    SAVE_OUTCOMES,
    SPELL_IDS,
    isSaveSpellId,
    spellById,
    type CustomSave,
    type AttackSpellId,
    type SpellId,
} from './spells';
import { WEAPONS } from './weapons';

export const STORAGE_KEY = 'bg3-simulator';
export const UNREADABLE_KEY = 'bg3-simulator.unreadable';
export const STORAGE_VERSION = 1;

const ROLL_MODES: readonly RollMode[] = ['normal', 'advantage', 'disadvantage'];
const WEAPON_IDS = WEAPONS.map((weapon) => weapon.id);
const ITERATIONS = ITERATION_PRESETS.map((preset) => preset.value);
const MAX_SEED_LENGTH = 30;
const MAX_ID_LENGTH = 40;

export type SavedBuild = {
    /** The build's character name when it was saved; unique among saved builds. */
    name: string;
    build: Build;
    /** ISO 8601 time of the last save. */
    savedAt: string;
};

export type StoredState = {
    build: Build;
    scenario: Scenario;
    settings: RunSettings;
    /** The pinned A's build; its run isn't stored. */
    pinned: Build | null;
    saved: SavedBuild[];
};

// --- Validation -----------------------------------------------------------------

class Unreadable extends Error {}

type JsonObject = Record<string, unknown>;

function fail(path: string, expected: string): never {
    throw new Unreadable(`${path} should be ${expected}`);
}

function object(raw: unknown, path: string): JsonObject {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
        fail(path, 'an object');
    }
    return raw as JsonObject;
}

function list(raw: unknown, path: string): unknown[] {
    if (!Array.isArray(raw)) {
        fail(path, 'a list');
    }
    return raw;
}

function int(raw: unknown, path: string, min: number, max: number): number {
    if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < min || raw > max) {
        fail(path, `a whole number from ${min} to ${max}`);
    }
    return raw;
}

function bool(raw: unknown, path: string): boolean {
    if (typeof raw !== 'boolean') {
        fail(path, 'true or false');
    }
    return raw;
}

function text(raw: unknown, path: string, maxLength: number): string {
    if (typeof raw !== 'string' || raw.length > maxLength) {
        fail(path, `text of at most ${maxLength} characters`);
    }
    return raw;
}

function oneOf<T extends string | number>(raw: unknown, path: string, allowed: readonly T[]): T {
    if (!allowed.includes(raw as T)) {
        fail(path, `one of ${allowed.join(', ')}`);
    }
    return raw as T;
}

/** A field's stored value, or `fallback` when an older save doesn't have it. */
function field(raw: JsonObject, key: string, fallback: unknown): unknown {
    return raw[key] === undefined ? fallback : raw[key];
}

function parseAbilities(raw: unknown, path: string): AbilityScores {
    const scores = object(raw, path);
    const parsed = {} as AbilityScores;
    for (const ability of ABILITIES) {
        parsed[ability] = int(
            field(scores, ability, BASE_CHARACTER.abilities[ability]),
            `${path}.${ability}`,
            MIN_ABILITY_SCORE,
            MAX_ABILITY_SCORE,
        );
    }
    return parsed;
}

function parseFeats(raw: unknown, path: string): Feats {
    const feats = object(raw, path);
    const parsed = {} as Feats;
    for (const feat of Object.keys(BASE_CHARACTER.feats) as (keyof Feats)[]) {
        parsed[feat] = bool(field(feats, feat, BASE_CHARACTER.feats[feat]), `${path}.${feat}`);
    }
    return parsed;
}

function parseCharacter(raw: unknown, path: string): Character {
    const c = object(raw, path);
    const value = (key: keyof Character) => field(c, key, BASE_CHARACTER[key]);
    const at = (key: keyof Character) => `${path}.${key}`;
    return {
        name: text(value('name'), at('name'), MAX_NAME_LENGTH),
        level: int(value('level'), at('level'), MIN_LEVEL, MAX_LEVEL),
        abilities: parseAbilities(value('abilities'), at('abilities')),
        halflingLuck: bool(value('halflingLuck'), at('halflingLuck')),
        sneakAttackDice: int(value('sneakAttackDice'), at('sneakAttackDice'), 0, MAX_SNEAK_ATTACK_DICE),
        attacksPerAction: int(value('attacksPerAction'), at('attacksPerAction'), 1, MAX_ATTACKS_PER_ACTION),
        critThreshold: int(value('critThreshold'), at('critThreshold'), MIN_CRIT_THRESHOLD, MAX_CRIT_THRESHOLD),
        fastHands: bool(value('fastHands'), at('fastHands')),
        fightingStyle: oneOf(value('fightingStyle'), at('fightingStyle'), FIGHTING_STYLES),
        feats: parseFeats(value('feats'), at('feats')),
        spellcastingAbility: oneOf(
            value('spellcastingAbility'),
            at('spellcastingAbility'),
            SPELLCASTING_ABILITIES,
        ),
        agonisingBlast: bool(value('agonisingBlast'), at('agonisingBlast')),
    };
}

// Saves from before S12 store a weapon's extra damage as `dice`, one of these.
const OLD_EXTRA_DICE = ['1d4', '1d6', '1d8', '1d10', '1d12', '2d6'] as const;

/** A bonus row's optional name (blank in older saves). */
function parseName(row: JsonObject, path: string): string {
    return text(field(row, 'name', ''), `${path}.name`, MAX_NAME_LENGTH);
}

function parseRoll(row: JsonObject, path: string): BonusRoll {
    return {
        count: int(row.count, `${path}.count`, 0, MAX_BONUS_DICE),
        die: oneOf(row.die, `${path}.die`, BONUS_DICE),
        flat: int(row.flat, `${path}.flat`, 0, MAX_BONUS_FLAT),
    };
}

function parseExtraDamage(raw: unknown, path: string): ExtraDamage {
    const extra = object(raw, path);
    const damageType = oneOf(extra.damageType, `${path}.damageType`, EXTRA_DAMAGE_TYPES);
    if (extra.count === undefined && extra.dice !== undefined) {
        const [count, sides] = oneOf(extra.dice, `${path}.dice`, OLD_EXTRA_DICE).split('d');
        return { name: '', count: Number(count), die: oneOf(`d${sides}`, `${path}.dice`, BONUS_DICE), flat: 0, damageType };
    }
    return { name: parseName(extra, path), ...parseRoll(extra, path), damageType };
}

function parseToHit(raw: unknown, path: string): AttackRollBonus {
    const bonus = object(raw, path);
    return { name: parseName(bonus, path), ...parseRoll(bonus, path) };
}

function parseSaveDc(raw: unknown, path: string): SaveDcBonus {
    const bonus = object(raw, path);
    return { name: parseName(bonus, path), flat: int(bonus.flat, `${path}.flat`, 0, MAX_BONUS_FLAT) };
}

/** The rows under `key`, or none when an older save doesn't have them. */
function rows<T>(raw: JsonObject, key: string, path: string, parse: (row: unknown, path: string) => T): T[] {
    const items = list(field(raw, key, []), `${path}.${key}`);
    if (items.length > MAX_BONUS_ROWS) {
        fail(`${path}.${key}`, `a list of at most ${MAX_BONUS_ROWS}`);
    }
    return items.map((row, i) => parse(row, `${path}.${key}[${i}]`));
}

function parseAttackBonuses(raw: JsonObject, path: string): AttackBonuses {
    return {
        toHit: rows(raw, 'toHit', path, parseToHit),
        extraDamage: rows(raw, 'extraDamage', path, parseExtraDamage),
    };
}

function parseBonuses(raw: unknown, path: string): Bonuses {
    const bonuses = object(raw, path);
    const weapons = object(field(bonuses, 'weapons', NO_BONUSES.weapons), `${path}.weapons`);
    const spells = object(field(bonuses, 'spells', NO_BONUSES.spells), `${path}.spells`);
    return {
        weapons: parseAttackBonuses(weapons, `${path}.weapons`),
        spells: {
            ...parseAttackBonuses(spells, `${path}.spells`),
            saveDc: rows(spells, 'saveDc', `${path}.spells`, parseSaveDc),
        },
    };
}

function parseWeaponSlot(raw: unknown, path: string): WeaponSlot {
    const slot = object(raw, path);
    return {
        weaponId: oneOf(slot.weaponId, `${path}.weaponId`, WEAPON_IDS),
        enchantment: int(field(slot, 'enchantment', 0), `${path}.enchantment`, 0, MAX_ENCHANTMENT),
        extraDamage: rows(slot, 'extraDamage', path, parseExtraDamage),
    };
}

function parseOffHand(raw: unknown, path: string): OffHand {
    const offHand = object(raw, path);
    const kind = oneOf(offHand.kind, `${path}.kind`, ['empty', 'shield', 'weapon'] as const);
    return kind === 'weapon'
        ? { kind, weapon: parseWeaponSlot(offHand.weapon, `${path}.weapon`) }
        : { kind };
}

function parseAttack(raw: unknown, path: string): PlannedAttack {
    const attack = object(raw, path);
    const id = text(attack.id, `${path}.id`, MAX_ID_LENGTH);
    if (id === '') {
        fail(`${path}.id`, 'non-empty');
    }
    // Saves from before spells have no kind: they were all weapon attacks.
    const kind = oneOf(field(attack, 'kind', 'weapon'), `${path}.kind`, ['weapon', 'spell'] as const);
    const spellId =
        kind === 'spell'
            ? oneOf(attack.spellId, `${path}.spellId`, [...SPELL_IDS, CUSTOM_SPELL, CUSTOM_SAVE])
            : null;
    if (spellId === CUSTOM_SAVE) {
        // The target rolls a save: there's no roll mode of yours to keep.
        return { id, kind: 'spell', spellId, save: parseCustomSave(attack.save, `${path}.save`) };
    }
    if (spellId !== null && isSaveSpellId(spellId)) {
        return { id, kind: 'spell', spellId, ...parseCatalogChoices(attack, path, spellId) };
    }
    const rollMode = oneOf(field(attack, 'rollMode', 'normal'), `${path}.rollMode`, ROLL_MODES);
    return spellId === null
        ? { id, kind: 'weapon', hand: oneOf(attack.hand, `${path}.hand`, ['main', 'off'] as const), rollMode }
        : parseSpellCast(attack, path, id, spellId, rollMode);
}

function parseCustomSave(raw: unknown, path: string): CustomSave {
    const save = object(raw, path);
    const at = (key: string) => `${path}.${key}`;
    return {
        name: text(save.name, at('name'), MAX_NAME_LENGTH),
        dice: int(save.dice, at('dice'), 1, MAX_SPELL_DICE),
        die: oneOf(save.die, at('die'), DICE),
        damageType: oneOf(save.damageType, at('damageType'), TARGET_DAMAGE_TYPES),
        ability: oneOf(save.ability, at('ability'), ABILITIES),
        onSuccess: oneOf(save.onSuccess, at('onSuccess'), SAVE_OUTCOMES),
    };
}

function parseSpellCast(
    cast: JsonObject,
    path: string,
    id: string,
    spellId: SpellAttackCast['spellId'],
    rollMode: RollMode,
): SpellAttackCast {
    if (spellId !== CUSTOM_SPELL) {
        return parseCatalogCast(cast, path, id, spellId, rollMode);
    }
    const custom = object(cast.custom, `${path}.custom`);
    const at = (key: string) => `${path}.custom.${key}`;
    return {
        id,
        kind: 'spell',
        spellId,
        custom: {
            name: text(custom.name, at('name'), MAX_NAME_LENGTH),
            dice: int(custom.dice, at('dice'), 1, MAX_SPELL_DICE),
            die: oneOf(custom.die, at('die'), DICE),
            damageType: oneOf(custom.damageType, at('damageType'), TARGET_DAMAGE_TYPES),
            attackRolls: int(custom.attackRolls, at('attackRolls'), 1, MAX_SPELL_ATTACK_ROLLS),
        },
        rollMode,
    };
}

/**
 * A catalog spell's slot and damage type, when it has them: absent ones stay
 * absent (its lowest slot, its first type). A cantrip's slot, or a type for a
 * spell without variants, is dropped.
 */
function parseCatalogChoices(
    cast: JsonObject,
    path: string,
    spellId: SpellId,
): { slot?: number; damageType?: DamageType } {
    const spell = spellById(spellId);
    const choices: { slot?: number; damageType?: DamageType } = {};
    if (spell.level > 0 && cast.slot !== undefined) {
        choices.slot = int(cast.slot, `${path}.slot`, spell.level, MAX_SPELL_SLOT);
    }
    if (spell.variants !== undefined && cast.damageType !== undefined) {
        const types = spell.variants.map((variant) => variant.damageType);
        choices.damageType = oneOf(cast.damageType, `${path}.damageType`, types);
    }
    return choices;
}

function parseCatalogCast(
    cast: JsonObject,
    path: string,
    id: string,
    spellId: AttackSpellId,
    rollMode: RollMode,
): CatalogSpellCast {
    return { id, kind: 'spell', spellId, rollMode, ...parseCatalogChoices(cast, path, spellId) };
}

function parseTurn(raw: unknown, path: string): Turn {
    const turn = object(raw, path);
    const attacks = list(turn.attacks, `${path}.attacks`).map((attack, i) =>
        parseAttack(attack, `${path}.attacks[${i}]`),
    );
    if (new Set(attacks.map((attack) => attack.id)).size !== attacks.length) {
        fail(`${path}.attacks`, 'attacks with unique ids');
    }
    return {
        attacks,
        actionSurge: bool(field(turn, 'actionSurge', false), `${path}.actionSurge`),
        blessed: bool(field(turn, 'blessed', false), `${path}.blessed`),
        mark: oneOf(field(turn, 'mark', 'none'), `${path}.mark`, MARKS),
    };
}

/** A build read back from storage. Throws if it isn't one the editor could have made. */
export function parseBuild(raw: unknown, path = 'build'): Build {
    const build = object(raw, path);
    return {
        character: parseCharacter(build.character, `${path}.character`),
        mainHand: parseWeaponSlot(build.mainHand, `${path}.mainHand`),
        offHand: parseOffHand(build.offHand, `${path}.offHand`),
        bonuses: parseBonuses(field(build, 'bonuses', NO_BONUSES), `${path}.bonuses`),
        turn: parseTurn(build.turn, `${path}.turn`),
    };
}

function parseScenario(raw: unknown, path: string): Scenario {
    const scenario = object(raw, path);
    return {
        targetAc: int(
            field(scenario, 'targetAc', DEFAULT_SCENARIO.targetAc),
            `${path}.targetAc`,
            MIN_TARGET_AC,
            MAX_TARGET_AC,
        ),
        allyNextToTarget: bool(
            field(scenario, 'allyNextToTarget', DEFAULT_SCENARIO.allyNextToTarget),
            `${path}.allyNextToTarget`,
        ),
        defenses: parseDefenses(field(scenario, 'defenses', DEFAULT_SCENARIO.defenses), `${path}.defenses`),
        saves: parseSaveBonuses(field(scenario, 'saves', DEFAULT_SCENARIO.saves), `${path}.saves`),
        targetHurt: bool(field(scenario, 'targetHurt', DEFAULT_SCENARIO.targetHurt), `${path}.targetHurt`),
    };
}

function parseSaveBonuses(raw: unknown, path: string): SaveBonuses {
    const saves = object(raw, path);
    const bonus = (ability: Ability) =>
        int(field(saves, ability, 0), `${path}.${ability}`, MIN_SAVE_BONUS, MAX_SAVE_BONUS);
    return {
        strength: bonus('strength'),
        dexterity: bonus('dexterity'),
        constitution: bonus('constitution'),
        intelligence: bonus('intelligence'),
        wisdom: bonus('wisdom'),
        charisma: bonus('charisma'),
    };
}

function parseDefenses(raw: unknown, path: string): TargetDefense[] {
    const defenses = list(raw, path).map((item, i) => {
        const defense = object(item, `${path}[${i}]`);
        return {
            damageType: oneOf(defense.damageType, `${path}[${i}].damageType`, TARGET_DAMAGE_TYPES),
            defense: oneOf(defense.defense, `${path}[${i}].defense`, DEFENSES),
        };
    });
    if (new Set(defenses.map((d) => d.damageType)).size !== defenses.length) {
        fail(path, 'at most one defense per damage type');
    }
    return defenses;
}

function parseSettings(raw: unknown, path: string): RunSettings {
    const settings = object(raw, path);
    return {
        iterations: oneOf(
            field(settings, 'iterations', DEFAULT_RUN_SETTINGS.iterations),
            `${path}.iterations`,
            ITERATIONS,
        ),
        seed: text(field(settings, 'seed', DEFAULT_RUN_SETTINGS.seed), `${path}.seed`, MAX_SEED_LENGTH),
    };
}

function parseSavedBuild(raw: unknown, path: string): SavedBuild {
    const entry = object(raw, path);
    const name = text(entry.name, `${path}.name`, MAX_NAME_LENGTH).trim();
    if (name === '') {
        fail(`${path}.name`, 'non-empty');
    }
    return {
        name,
        build: parseBuild(entry.build, `${path}.build`),
        savedAt: text(field(entry, 'savedAt', ''), `${path}.savedAt`, 40),
    };
}

// --- Reading and writing --------------------------------------------------------

export type ReadResult = {
    state: StoredState;
    /** What couldn't be read; empty when everything could. */
    problems: string[];
};

/**
 * Read stored text, recovering what it can: each part that can't be read
 * falls back to its default (or, for a saved build, is skipped) and is listed
 * in `problems`.
 */
export function readStoredState(json: string | null, defaults: StoredState): ReadResult {
    if (json === null) {
        return { state: defaults, problems: [] };
    }

    const problems: string[] = [];
    function attempt<T>(read: () => T, fallback: T): T {
        try {
            return read();
        } catch (error: unknown) {
            if (!(error instanceof Unreadable)) {
                throw error;
            }
            problems.push(error.message);
            return fallback;
        }
    }

    let root: JsonObject;
    try {
        root = object(JSON.parse(json), 'saved data');
    } catch (error: unknown) {
        const message = error instanceof Unreadable ? error.message : 'saved data is not valid JSON';
        return { state: defaults, problems: [message] };
    }
    if (root.version !== STORAGE_VERSION) {
        return {
            state: defaults,
            problems: [`saved data has version ${String(root.version)}, not ${STORAGE_VERSION}`],
        };
    }

    const saved: SavedBuild[] = [];
    for (const [i, raw] of attempt(() => list(root.saved ?? [], 'saved'), []).entries()) {
        const entry = attempt(() => parseSavedBuild(raw, `saved[${i}]`), null);
        if (entry !== null && saved.some((other) => other.name === entry.name)) {
            problems.push(`saved[${i}].name repeats "${entry.name}"`);
        } else if (entry !== null) {
            saved.push(entry);
        }
    }

    return {
        state: {
            build: attempt(() => parseBuild(root.build), defaults.build),
            scenario: attempt(() => parseScenario(root.scenario ?? {}, 'scenario'), defaults.scenario),
            settings: attempt(() => parseSettings(root.settings ?? {}, 'settings'), defaults.settings),
            pinned: attempt(
                () => (root.pinned == null ? null : parseBuild(root.pinned, 'pinned')),
                defaults.pinned,
            ),
            saved,
        },
        problems,
    };
}

export function serializeState(state: StoredState): string {
    return JSON.stringify({ version: STORAGE_VERSION, ...state });
}

/** The notice shown when stored data couldn't all be read. */
export function unreadableNotice(problems: string[]): string {
    const count = problems.length === 1 ? 'Part of your saved data' : `${problems.length} parts of your saved data`;
    return (
        `${count} couldn't be read, so defaults were used instead (first problem: ${problems[0]}). ` +
        `The original was kept in this browser's storage under "${UNREADABLE_KEY}".`
    );
}

function messageOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

export type LoadResult = { state: StoredState; notice: string | null };

/** Load from `storage`, keeping a copy of anything unreadable before it's overwritten. */
export function loadState(storage: Storage, defaults: StoredState): LoadResult {
    let json: string | null;
    try {
        json = storage.getItem(STORAGE_KEY);
    } catch (error: unknown) {
        return { state: defaults, notice: `Couldn't read your saved data: ${messageOf(error)}` };
    }

    const { state, problems } = readStoredState(json, defaults);
    if (problems.length === 0 || json === null) {
        return { state, notice: null };
    }
    try {
        storage.setItem(UNREADABLE_KEY, json);
    } catch (error: unknown) {
        return {
            state,
            notice: `${unreadableNotice(problems)} Keeping that copy failed: ${messageOf(error)}`,
        };
    }
    return { state, notice: unreadableNotice(problems) };
}

/** Save to `storage`; returns why it failed, or null. */
export function saveState(storage: Storage, state: StoredState): string | null {
    try {
        storage.setItem(STORAGE_KEY, serializeState(state));
        return null;
    } catch (error: unknown) {
        return messageOf(error);
    }
}

// --- Named builds ---------------------------------------------------------------

/** Save `build` as `name`, replacing a saved build of that name in place. */
export function withSavedBuild(saved: SavedBuild[], name: string, build: Build, savedAt: Date): SavedBuild[] {
    const entry = { name, build, savedAt: savedAt.toISOString() };
    return saved.some((other) => other.name === name)
        ? saved.map((other) => (other.name === name ? entry : other))
        : [...saved, entry];
}

export function withoutSavedBuild(saved: SavedBuild[], name: string): SavedBuild[] {
    return saved.filter((entry) => entry.name !== name);
}
