import { describe, expect, test, vi } from 'vitest';

import { DEFAULT_RUN_SETTINGS, DEFAULT_SCENARIO, NO_BONUSES, NO_SAVE_BONUSES, type Build } from './model';
import { AGONISING_WARLOCK, CHAMPION_FIGHTER, PRESETS, THIEF_ROGUE } from './presets';
import {
    STORAGE_KEY,
    STORAGE_VERSION,
    UNREADABLE_KEY,
    loadState,
    parseBuild,
    readStoredState,
    saveState,
    serializeState,
    withSavedBuild,
    withoutSavedBuild,
    type StoredState,
} from './storage';

const ROGUE = THIEF_ROGUE.build;
const FIGHTER = CHAMPION_FIGHTER.build;

const DEFAULTS: StoredState = {
    build: ROGUE,
    scenario: DEFAULT_SCENARIO,
    settings: DEFAULT_RUN_SETTINGS,
    pinned: null,
    saved: [],
};

const STATE: StoredState = {
    build: FIGHTER,
    scenario: {
        targetAc: 21,
        allyNextToTarget: false,
        saves: { ...NO_SAVE_BONUSES, dexterity: 4, wisdom: -1 },
        targetHurt: false,
        defenses: [
            { damageType: 'fire', defense: 'immune' },
            { damageType: 'slashing', defense: 'resistant' },
        ],
    },
    settings: { iterations: 1_000, seed: '' },
    pinned: ROGUE,
    saved: [{ name: 'Thief Rogue 4', build: ROGUE, savedAt: '2026-11-08T17:00:00.000Z' }],
};

/** A copy of `value` with `change` applied: what a hand-edited or older save looks like. */
function edited<T>(value: T, change: (copy: any) => void): T {
    const copy = structuredClone(value);
    change(copy);
    return copy;
}

const stored = (state: unknown) => JSON.stringify({ version: STORAGE_VERSION, ...(state as object) });

test('a saved state reads back unchanged', () => {
    expect(readStoredState(serializeState(STATE), DEFAULTS)).toEqual({ state: STATE, problems: [] });
});

test('nothing saved yet gives the defaults', () => {
    expect(readStoredState(null, DEFAULTS)).toEqual({ state: DEFAULTS, problems: [] });
});

/** A custom spell cast with `changes` to its numbers. */
function withCustom(changes: Record<string, unknown>): unknown {
    const cast = { id: 'x', kind: 'spell', spellId: 'custom', custom: { name: 'Lance', dice: 2, die: 'd6', damageType: 'fire', attackRolls: 1 } };
    return { ...cast, custom: { ...cast.custom, ...changes } };
}

/** A bonus row (1d4 fire, unnamed) with `changes`. */
function roll(changes: Record<string, unknown>): unknown {
    return { name: '', count: 1, die: 'd4', flat: 0, damageType: 'fire', ...changes };
}

/** A custom save spell cast with `changes` to its numbers. */
function withSave(changes: Record<string, unknown>): unknown {
    const save = { name: 'Fireball', dice: 8, die: 'd6', damageType: 'fire', ability: 'dexterity', onSuccess: 'half' };
    return { id: 'x', kind: 'spell', spellId: 'custom_save', save: { ...save, ...changes } };
}

describe('parseBuild', () => {
    test('accepts every preset', () => {
        for (const preset of PRESETS) {
            expect(parseBuild(structuredClone(preset.build))).toEqual(preset.build);
        }
    });

    test.each([10, 17, 20])('keeps a crit threshold of %i', (critThreshold) => {
        expect(parseBuild(edited(ROGUE, (b) => (b.character.critThreshold = critThreshold))).character.critThreshold).toBe(
            critThreshold,
        );
    });

    test('keeps spell casts and spellcasting settings', () => {
        const warlock = AGONISING_WARLOCK.build;

        expect(parseBuild(structuredClone(warlock)).turn.attacks).toEqual([
            { id: 'attack-1', kind: 'spell', spellId: 'eldritch_blast', rollMode: 'normal' },
        ]);
        expect(parseBuild(structuredClone(warlock)).character).toMatchObject({
            spellcastingAbility: 'charisma',
            agonisingBlast: true,
        });
    });

    test('keeps a custom spell attack as typed', () => {
        const cast = {
            id: 'attack-1',
            kind: 'spell',
            spellId: 'custom',
            custom: { name: '', dice: 20, die: 'd4', damageType: 'psychic', attackRolls: 10 },
            rollMode: 'advantage',
        } as const;
        const build = { ...AGONISING_WARLOCK.build, turn: { ...AGONISING_WARLOCK.build.turn, attacks: [cast] } };

        expect(parseBuild(structuredClone(build))).toEqual(build);
    });

    test("keeps a leveled spell's slot and type; absent ones stay absent", () => {
        const warlock = AGONISING_WARLOCK.build;
        const casts = [
            { id: 'attack-1', kind: 'spell', spellId: 'scorching_ray', rollMode: 'normal', slot: 6 },
            { id: 'attack-2', kind: 'spell', spellId: 'chromatic_orb', rollMode: 'advantage', slot: 1, damageType: 'poison' },
            { id: 'attack-3', kind: 'spell', spellId: 'guiding_bolt', rollMode: 'normal' },
        ] as const;
        const build = { ...warlock, turn: { ...warlock.turn, attacks: [...casts] } };

        expect(parseBuild(structuredClone(build))).toEqual(build);
    });

    test('keeps catalog save spells without a roll mode, and a stray one is dropped', () => {
        const warlock = AGONISING_WARLOCK.build;
        const casts = [
            { id: 'attack-1', kind: 'spell', spellId: 'fireball', slot: 5 },
            { id: 'attack-2', kind: 'spell', spellId: 'toll_the_dead' },
        ] as const;
        const build = { ...warlock, turn: { ...warlock.turn, attacks: [...casts] } };

        expect(parseBuild(structuredClone(build))).toEqual(build);
        expect(parseBuild(edited(build, (b) => (b.turn.attacks[1].rollMode = 'advantage')))).toEqual(build);
        expect(() => parseBuild(edited(build, (b) => (b.turn.attacks[0].slot = 2)))).toThrow(
            'build.turn.attacks[0].slot should be a whole number from 3 to 6',
        );
    });

    test("keeps the turn's mark on the target; older saves have none", () => {
        const hexed = { ...ROGUE, turn: { ...ROGUE.turn, mark: 'hex' as const } };

        expect(parseBuild(structuredClone(hexed))).toEqual(hexed);
        expect(parseBuild(edited(ROGUE, (b) => delete b.turn.mark)).turn.mark).toBe('none');
        expect(() => parseBuild(edited(ROGUE, (b) => (b.turn.mark = 'bless')))).toThrow(
            'build.turn.mark should be one of none, hex, hunters_mark',
        );
    });

    test('drops a slot on a cantrip, and a damage type on a spell without a choice', () => {
        const warlock = AGONISING_WARLOCK.build;
        const stray = edited(warlock, (b) => {
            b.turn.attacks[0].slot = 3;
            b.turn.attacks[0].damageType = 'fire';
        });

        expect(parseBuild(stray)).toEqual(warlock);
    });

    test('keeps a custom saving-throw spell as typed, with no roll mode', () => {
        const cast = {
            id: 'attack-2',
            kind: 'spell',
            spellId: 'custom_save',
            save: { name: '', dice: 20, die: 'd12', damageType: 'psychic', ability: 'charisma', onSuccess: 'none' },
        } as const;
        const warlock = AGONISING_WARLOCK.build;
        const build = { ...warlock, turn: { ...warlock.turn, attacks: [...warlock.turn.attacks, cast] } };

        expect(parseBuild(structuredClone(build))).toEqual(build);
        // A stray roll mode on a save is dropped: the target rolls it.
        expect(parseBuild(edited(build, (b) => (b.turn.attacks[1].rollMode = 'advantage')))).toEqual(build);
    });

    test('reads a save from before spells: attacks without a kind are weapon attacks', () => {
        const older = edited(ROGUE, (b) => {
            for (const attack of b.turn.attacks) {
                delete attack.kind;
            }
            delete b.character.spellcastingAbility;
            delete b.character.agonisingBlast;
            delete b.character.feats.spellSniper;
        });

        expect(parseBuild(older)).toEqual(ROGUE);
    });

    test('fills fields an older save lacks with their defaults', () => {
        const older = edited(ROGUE, (b) => {
            delete b.character.fastHands;
            delete b.character.abilities.charisma;
            delete b.character.feats.dualWielder;
            delete b.mainHand.extraDamage;
            delete b.bonuses;
            delete b.turn.blessed;
            delete b.turn.attacks[0].rollMode;
        });

        const build = parseBuild(older);

        expect(build.character.fastHands).toBe(false);
        expect(build.character.abilities.charisma).toBe(10);
        expect(build.character.feats.dualWielder).toBe(false);
        expect(build.mainHand.extraDamage).toEqual([]);
        expect(build.bonuses).toEqual(NO_BONUSES);
        expect(build.turn.blessed).toBe(false);
        expect(build.turn.attacks[0]).toMatchObject({ rollMode: 'normal' });
    });

    test('reads extra damage saved before S12, when its amount was called dice', () => {
        const older = edited(ROGUE, (b) => {
            b.mainHand.extraDamage = [{ dice: '1d6', damageType: 'fire' }];
        });

        expect(parseBuild(older).mainHand.extraDamage).toEqual([
            { name: '', count: 1, die: 'd6', flat: 0, damageType: 'fire' },
        ]);
        const twoDice = edited(ROGUE, (b) => {
            b.mainHand.extraDamage = [{ dice: '2d6', damageType: 'cold' }];
        });
        expect(parseBuild(twoDice).mainHand.extraDamage).toEqual([
            { name: '', count: 2, die: 'd6', flat: 0, damageType: 'cold' },
        ]);
    });

    test('keeps named bonuses from gear and effects, and fills what an older save lacks', () => {
        const bonuses: Build['bonuses'] = {
            weapons: {
                toHit: [{ name: 'Gloves', count: 1, die: 'd20', flat: 2 }],
                extraDamage: [{ name: '', count: 0, die: 'd4', flat: 20, damageType: 'radiant' }],
            },
            spells: {
                toHit: [],
                extraDamage: [{ name: 'Staff of Fire', count: 20, die: 'd12', flat: 0, damageType: 'fire' }],
                saveDc: [{ name: 'Arcane Acuity', flat: 3 }],
            },
        };
        const geared = { ...ROGUE, bonuses };

        expect(parseBuild(JSON.parse(JSON.stringify(geared))).bonuses).toEqual(bonuses);
        const partial = edited(geared, (b) => {
            delete b.bonuses.spells;
            delete b.bonuses.weapons.extraDamage;
            delete b.bonuses.weapons.toHit[0].name;
        });
        expect(parseBuild(partial).bonuses).toEqual({
            weapons: { toHit: [{ name: '', count: 1, die: 'd20', flat: 2 }], extraDamage: [] },
            spells: NO_BONUSES.spells,
        });
    });

    test.each<[string, (b: any) => void, string]>([
        ['not an object', (b) => (b.character = 'rogue'), 'build.character should be an object'],
        ['a level out of range', (b) => (b.character.level = 13), 'build.character.level should be a whole number from 1 to 12'],
        ['a fractional score', (b) => (b.character.abilities.dexterity = 17.5), 'build.character.abilities.dexterity'],
        ['an unknown weapon', (b) => (b.mainHand.weaponId = 'lightsaber'), 'build.mainHand.weaponId should be one of'],
        ['a too-high enchantment', (b) => (b.offHand.weapon.enchantment = 4), 'build.offHand.weapon.enchantment'],
        ['an unknown fighting style', (b) => (b.character.fightingStyle = 'kung_fu'), 'build.character.fightingStyle'],
        ['a crit threshold below 10', (b) => (b.character.critThreshold = 9), 'build.character.critThreshold should be a whole number from 10 to 20'],
        ['a crit threshold above 20', (b) => (b.character.critThreshold = 21), 'build.character.critThreshold should be a whole number from 10 to 20'],
        ['a fractional crit threshold', (b) => (b.character.critThreshold = 17.5), 'build.character.critThreshold'],
        ['too many extra damage dice', (b) => (b.mainHand.extraDamage = [roll({ count: 21, damageType: 'fire' })]), 'build.mainHand.extraDamage[0].count should be a whole number from 0 to 20'],
        ['bad old extra damage', (b) => (b.mainHand.extraDamage = [{ dice: '11', damageType: 'fire' }]), 'build.mainHand.extraDamage[0].dice'],
        ['bonuses that are not an object', (b) => (b.bonuses = []), 'build.bonuses should be an object'],
        ['a too-high flat attack roll bonus', (b) => (b.bonuses.weapons.toHit = [roll({ flat: 21 })]), 'build.bonuses.weapons.toHit[0].flat should be a whole number from 0 to 20'],
        ['an unknown bonus die', (b) => (b.bonuses.spells.toHit = [roll({ die: 'd3' })]), 'build.bonuses.spells.toHit[0].die should be one of d4, d6, d8, d10, d12, d20'],
        ['a too-long bonus name', (b) => (b.bonuses.spells.toHit = [roll({ name: 'x'.repeat(61) })]), 'build.bonuses.spells.toHit[0].name'],
        ['a negative save DC bonus', (b) => (b.bonuses.spells.saveDc = [{ name: '', flat: -1 }]), 'build.bonuses.spells.saveDc[0].flat should be a whole number from 0 to 20'],
        ['save DC bonuses that are not a list', (b) => (b.bonuses.spells.saveDc = 3), 'build.bonuses.spells.saveDc should be a list'],
        ['too many bonus rows', (b) => (b.bonuses.weapons.toHit = Array(11).fill(roll({}))), 'build.bonuses.weapons.toHit should be a list of at most 10'],
        ['untyped bonus damage', (b) => (b.bonuses.spells.extraDamage = [roll({ damageType: 'untyped' })]), 'build.bonuses.spells.extraDamage[0].damageType'],
        ['an unknown off hand', (b) => (b.offHand = { kind: 'torch' }), 'build.offHand.kind'],
        ['an unknown roll mode', (b) => (b.turn.attacks[1].rollMode = 'lucky'), 'build.turn.attacks[1].rollMode'],
        ['an unknown attack kind', (b) => (b.turn.attacks[0].kind = 'prayer'), 'build.turn.attacks[0].kind should be one of weapon, spell'],
        ['an unknown spell', (b) => (b.turn.attacks[0] = { id: 'x', kind: 'spell', spellId: 'wish' }), 'build.turn.attacks[0].spellId should be one of fire_bolt'],
        ['a spell without a spell', (b) => (b.turn.attacks[0] = { id: 'x', kind: 'spell' }), 'build.turn.attacks[0].spellId'],
        ['a slot below the spell level', (b) => (b.turn.attacks[0] = { id: 'x', kind: 'spell', spellId: 'scorching_ray', slot: 1 }), 'build.turn.attacks[0].slot should be a whole number from 2 to 6'],
        ['a slot above 6', (b) => (b.turn.attacks[0] = { id: 'x', kind: 'spell', spellId: 'guiding_bolt', slot: 7 }), 'build.turn.attacks[0].slot should be a whole number from 1 to 6'],
        ['a type the spell can not deal', (b) => (b.turn.attacks[0] = { id: 'x', kind: 'spell', spellId: 'chromatic_orb', damageType: 'radiant' }), 'build.turn.attacks[0].damageType should be one of thunder, acid, cold, fire, lightning, poison'],
        ['a save spell without its numbers', (b) => (b.turn.attacks[0] = { id: 'x', kind: 'spell', spellId: 'custom_save' }), 'build.turn.attacks[0].save should be an object'],
        ['an unknown save ability', (b) => (b.turn.attacks[0] = withSave({ ability: 'luck' })), 'build.turn.attacks[0].save.ability should be one of strength, dexterity'],
        ['an unknown save outcome', (b) => (b.turn.attacks[0] = withSave({ onSuccess: 'quarter' })), 'build.turn.attacks[0].save.onSuccess should be one of half, none'],
        ['too many save dice', (b) => (b.turn.attacks[0] = withSave({ dice: 21 })), 'build.turn.attacks[0].save.dice should be a whole number from 1 to 20'],
        ['an unknown save die', (b) => (b.turn.attacks[0] = withSave({ die: 'd3' })), 'build.turn.attacks[0].save.die'],
        ['an untyped save', (b) => (b.turn.attacks[0] = withSave({ damageType: 'untyped' })), 'build.turn.attacks[0].save.damageType'],
        ['a save without a name', (b) => (b.turn.attacks[0] = withSave({ name: 7 })), 'build.turn.attacks[0].save.name'],
        ['a custom spell without its numbers', (b) => (b.turn.attacks[0] = { id: 'x', kind: 'spell', spellId: 'custom' }), 'build.turn.attacks[0].custom should be an object'],
        ['no custom dice', (b) => (b.turn.attacks[0] = withCustom({ dice: 0 })), 'build.turn.attacks[0].custom.dice should be a whole number from 1 to 20'],
        ['too many custom dice', (b) => (b.turn.attacks[0] = withCustom({ dice: 21 })), 'build.turn.attacks[0].custom.dice should be a whole number from 1 to 20'],
        ['an unknown custom die', (b) => (b.turn.attacks[0] = withCustom({ die: 'd20' })), 'build.turn.attacks[0].custom.die should be one of d4, d6, d8, d10, d12'],
        ['an unknown custom damage type', (b) => (b.turn.attacks[0] = withCustom({ damageType: 'untyped' })), 'build.turn.attacks[0].custom.damageType should be one of'],
        ['too many custom attack rolls', (b) => (b.turn.attacks[0] = withCustom({ attackRolls: 11 })), 'build.turn.attacks[0].custom.attackRolls should be a whole number from 1 to 10'],
        ['a too-long custom name', (b) => (b.turn.attacks[0] = withCustom({ name: 'x'.repeat(61) })), 'build.turn.attacks[0].custom.name should be text of at most 60 characters'],
        ['a missing custom name', (b) => (b.turn.attacks[0] = withCustom({ name: undefined })), 'build.turn.attacks[0].custom.name'],
        ['an unknown spellcasting ability', (b) => (b.character.spellcastingAbility = 'strength'), 'build.character.spellcastingAbility should be one of intelligence, wisdom, charisma'],
        ['a non-boolean Agonising Blast', (b) => (b.character.agonisingBlast = 1), 'build.character.agonisingBlast should be true or false'],
        ['repeated attack ids', (b) => (b.turn.attacks[2].id = 'attack-1'), 'build.turn.attacks should be attacks with unique ids'],
        ['an empty attack id', (b) => (b.turn.attacks[0].id = ''), 'build.turn.attacks[0].id should be non-empty'],
        ['attacks that are not a list', (b) => (b.turn.attacks = {}), 'build.turn.attacks should be a list'],
        ['a missing section', (b) => delete b.turn, 'build.turn should be an object'],
        ['a wrong type', (b) => (b.character.halflingLuck = 'yes'), 'build.character.halflingLuck should be true or false'],
        ['a name that is too long', (b) => (b.character.name = 'x'.repeat(61)), 'build.character.name'],
    ])('rejects %s', (_, change, message) => {
        expect(() => parseBuild(edited(ROGUE, change))).toThrow(message);
    });
});

describe('recovering what can be read', () => {
    test('bad JSON or another version gives the defaults, with the reason', () => {
        expect(readStoredState('{"version": 1, "build"', DEFAULTS)).toEqual({
            state: DEFAULTS,
            problems: ['saved data is not valid JSON'],
        });
        expect(readStoredState('[]', DEFAULTS).problems).toEqual(['saved data should be an object']);
        expect(readStoredState(JSON.stringify({ ...STATE, version: 2 }), DEFAULTS)).toEqual({
            state: DEFAULTS,
            problems: ['saved data has version 2, not 1'],
        });
    });

    test('a bad part falls back to its default and the rest is kept', () => {
        const state = edited(STATE, (s) => {
            s.build.character.level = 99;
            s.scenario.targetAc = 0;
        });

        const result = readStoredState(stored(state), DEFAULTS);

        expect(result.state).toEqual({ ...STATE, build: ROGUE, scenario: DEFAULT_SCENARIO });
        expect(result.problems).toEqual([
            'build.character.level should be a whole number from 1 to 12',
            'scenario.targetAc should be a whole number from 1 to 36',
        ]);
    });

    test('an unreadable or repeated saved build is skipped, and the others are kept', () => {
        const fighterEntry = { name: 'Fighter', build: FIGHTER, savedAt: '' };
        const state = edited(STATE, (s) => {
            s.saved = [
                { name: 'Broken', build: { ...FIGHTER, mainHand: null }, savedAt: '' },
                fighterEntry,
                { ...fighterEntry, build: ROGUE },
            ];
        });

        const result = readStoredState(stored(state), DEFAULTS);

        expect(result.state.saved).toEqual([fighterEntry]);
        expect(result.problems).toEqual([
            'saved[0].build.mainHand should be an object',
            'saved[2].name repeats "Fighter"',
        ]);
    });

    test.each<[string, (s: any) => void, string]>([
        [
            'an unknown damage type',
            (s) => (s.scenario.defenses[0].damageType = 'untyped'),
            'scenario.defenses[0].damageType should be one of',
        ],
        [
            'an unknown defense',
            (s) => (s.scenario.defenses[1].defense = 'absorbs'),
            'scenario.defenses[1].defense should be one of resistant, vulnerable, immune',
        ],
        [
            'a damage type listed twice',
            (s) => (s.scenario.defenses[1].damageType = 'fire'),
            'scenario.defenses should be at most one defense per damage type',
        ],
        ['defenses that are not a list', (s) => (s.scenario.defenses = 'fire'), 'scenario.defenses should be a list'],
        [
            'a save bonus out of range',
            (s) => (s.scenario.saves.dexterity = 31),
            'scenario.saves.dexterity should be a whole number from -10 to 30',
        ],
        ['a fractional save bonus', (s) => (s.scenario.saves.wisdom = 1.5), 'scenario.saves.wisdom'],
        ['save bonuses that are not an object', (s) => (s.scenario.saves = [1, 2]), 'scenario.saves should be an object'],
    ])("a scenario with %s falls back to the default target", (_, change, problem) => {
        const result = readStoredState(stored(edited(STATE, change)), DEFAULTS);

        expect(result.state).toEqual({ ...STATE, scenario: DEFAULT_SCENARIO });
        expect(result.problems).toHaveLength(1);
        expect(result.problems[0]).toContain(problem);
    });

    test('a save from before target defenses reads back with none', () => {
        const older = edited(STATE, (s) => delete s.scenario.defenses);

        expect(readStoredState(stored(older), DEFAULTS)).toEqual({
            state: { ...STATE, scenario: { ...STATE.scenario, defenses: [] } },
            problems: [],
        });
    });

    test("a save from before the target's health reads back with a hurt target", () => {
        const older = edited(STATE, (s) => delete s.scenario.targetHurt);

        expect(readStoredState(stored(older), DEFAULTS).state.scenario.targetHurt).toBe(true);
        const bad = readStoredState(stored(edited(STATE, (s) => (s.scenario.targetHurt = 'yes'))), DEFAULTS);
        expect(bad.problems[0]).toContain('scenario.targetHurt should be true or false');
    });

    test('a save from before target save bonuses reads back with +0 to each', () => {
        const older = edited(STATE, (s) => delete s.scenario.saves);
        const partial = edited(STATE, (s) => delete s.scenario.saves.wisdom);

        expect(readStoredState(stored(older), DEFAULTS)).toEqual({
            state: { ...STATE, scenario: { ...STATE.scenario, saves: NO_SAVE_BONUSES } },
            problems: [],
        });
        expect(readStoredState(stored(partial), DEFAULTS).state.scenario.saves).toEqual({
            ...STATE.scenario.saves,
            wisdom: 0,
        });
    });

    test('missing optional parts get their defaults without a problem', () => {
        const result = readStoredState(JSON.stringify({ version: 1, build: FIGHTER }), DEFAULTS);

        expect(result).toEqual({ state: { ...DEFAULTS, build: FIGHTER }, problems: [] });
    });
});

describe('localStorage', () => {
    test('save and load round-trip through the storage key', () => {
        expect(saveState(localStorage, STATE)).toBeNull();
        expect(JSON.parse(localStorage.getItem(STORAGE_KEY) as string).version).toBe(1);

        expect(loadState(localStorage, DEFAULTS)).toEqual({ state: STATE, notice: null });
        expect(localStorage.getItem(UNREADABLE_KEY)).toBeNull();
    });

    test('keeps a copy of unreadable data, and says so', () => {
        localStorage.setItem(STORAGE_KEY, 'not json');

        const result = loadState(localStorage, DEFAULTS);

        expect(result.state).toEqual(DEFAULTS);
        expect(result.notice).toBe(
            "Part of your saved data couldn't be read, so defaults were used instead " +
                '(first problem: saved data is not valid JSON). ' +
                'The original was kept in this browser\'s storage under "bg3-simulator.unreadable".',
        );
        expect(localStorage.getItem(UNREADABLE_KEY)).toBe('not json');
    });

    test('a failing storage is reported, not thrown', () => {
        const broken = {
            getItem: vi.fn(() => {
                throw new Error('storage is disabled');
            }),
            setItem: vi.fn(() => {
                throw new Error('quota exceeded');
            }),
        } as unknown as Storage;

        expect(loadState(broken, DEFAULTS)).toEqual({
            state: DEFAULTS,
            notice: "Couldn't read your saved data: storage is disabled",
        });
        expect(saveState(broken, STATE)).toBe('quota exceeded');
    });
});

describe('named builds', () => {
    const at = new Date('2026-11-08T18:00:00Z');
    const saved = [{ name: 'Rogue', build: ROGUE, savedAt: 'earlier' }];

    test('saving adds a new name, and replaces an existing one in place', () => {
        const withFighter = withSavedBuild(saved, 'Fighter', FIGHTER, at);
        expect(withFighter.map((entry) => entry.name)).toEqual(['Rogue', 'Fighter']);
        expect(withFighter[1].savedAt).toBe('2026-11-08T18:00:00.000Z');

        const changed: Build = { ...ROGUE, turn: { ...ROGUE.turn, blessed: true } };
        const replaced = withSavedBuild(withFighter, 'Rogue', changed, at);
        expect(replaced.map((entry) => entry.name)).toEqual(['Rogue', 'Fighter']);
        expect(replaced[0].build).toBe(changed);
    });

    test('deleting removes only that name', () => {
        expect(withoutSavedBuild(withSavedBuild(saved, 'Fighter', FIGHTER, at), 'Rogue')).toEqual([
            { name: 'Fighter', build: FIGHTER, savedAt: '2026-11-08T18:00:00.000Z' },
        ]);
    });
});
