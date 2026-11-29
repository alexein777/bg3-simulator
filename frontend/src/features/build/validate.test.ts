import { describe, expect, test } from 'vitest';

import {
    DEFAULT_RUN_SETTINGS,
    DEFAULT_SCENARIO,
    addAttack,
    addSpell,
    setOffHand,
    setSpell,
    updateTargetSave,
    updateTurn,
    updateAbilities,
    updateCharacter,
    updateFeats,
    updateMainHand,
    type Build,
} from './model';
import { CHAMPION_FIGHTER, PRESETS, THIEF_ROGUE } from './presets';
import { validateSimulation, type BuildIssue } from './validate';

const ROGUE = THIEF_ROGUE.build;
const FIGHTER = CHAMPION_FIGHTER.build;

function issues(build: Build, scenario = DEFAULT_SCENARIO, settings = DEFAULT_RUN_SETTINGS) {
    return validateSimulation(build, scenario, settings);
}

function messages(found: BuildIssue[]): string[] {
    return found.map((issue) => issue.message);
}

test('every example build is valid', () => {
    for (const preset of PRESETS) {
        expect(issues(preset.build)).toEqual([]);
    }
});

describe('character', () => {
    test('rejects out-of-range level and ability scores', () => {
        const build = updateAbilities(updateCharacter(ROGUE, { level: 13 }), {
            strength: 7,
            dexterity: 31,
        });
        expect(messages(issues(build))).toEqual([
            'Level must be from 1 to 12.',
            'Strength must be from 8 to 30.',
            'Dexterity must be from 8 to 30.',
        ]);
    });

    test('checks all six ability scores, in character-sheet order', () => {
        const build = updateAbilities(ROGUE, {
            constitution: 7,
            intelligence: 31,
            wisdom: 7.5,
            charisma: 0,
        });
        expect(messages(issues(build))).toEqual([
            'Constitution must be from 8 to 30.',
            'Intelligence must be from 8 to 30.',
            'Wisdom must be from 8 to 30.',
            'Charisma must be from 8 to 30.',
        ]);
    });
});

describe('equipment', () => {
    test('a two-handed weapon cannot share hands', () => {
        const build = setOffHand(FIGHTER, { kind: 'shield' });
        expect(messages(issues(build))).toEqual(['Greataxe needs both hands. Empty your off hand.']);
    });

    test('a two-handed weapon cannot go in the off hand', () => {
        const build = setOffHand(ROGUE, {
            kind: 'weapon',
            weapon: { weaponId: 'greatsword', enchantment: 0, extraDamage: [] },
        });
        expect(messages(issues(build))).toEqual([
            "Greatsword is two-handed and can't be held in the off hand.",
        ]);
    });

    test('dual-wielding needs Light weapons unless you have Dual Wielder', () => {
        const rapier = updateMainHand(ROGUE, { weaponId: 'rapier' });
        expect(messages(issues(rapier))).toEqual([
            'Dual-wielding needs Light weapons in both hands, or the Dual Wielder feat.',
        ]);
        expect(issues(updateFeats(rapier, { dualWielder: true }))).toEqual([]);
    });
});

describe('turn', () => {
    test('needs at least one attack', () => {
        const build = { ...ROGUE, turn: { ...ROGUE.turn, attacks: [] } };
        expect(messages(issues(build))).toEqual(['Add at least one attack to your turn.']);
    });

    test('flags each off-hand attack when the off hand holds no weapon', () => {
        const build = setOffHand(ROGUE, { kind: 'empty' });
        expect(issues(build)).toEqual([
            { message: 'Off-hand attacks need a weapon in your off hand.', attackId: 'attack-2' },
            { message: 'Off-hand attacks need a weapon in your off hand.', attackId: 'attack-3' },
        ]);
    });

    test('flags attacks beyond the turn budget', () => {
        const noFastHands = updateCharacter(ROGUE, { fastHands: false });
        const tooMany = addAttack(addAttack(noFastHands, 'main'), 'off');
        expect(messages(issues(tooMany))).toEqual([
            'You planned 2 main-hand attacks, but your actions allow 1.',
            'You planned 3 off-hand attacks, but you have 1 bonus action(s).',
        ]);
    });
});

describe('spells in the turn', () => {
    test('a cast with no action left is flagged with what the turn needs', () => {
        const fighter = updateCharacter(CHAMPION_FIGHTER.build, { attacksPerAction: 2 });
        // One Attack action already started, a cantrip and another cantrip: 3 actions.
        const build = addSpell(addSpell(updateTurn(fighter, { actionSurge: true })));

        expect(messages(issues(build))).toEqual([
            'Your turn needs 3 actions (1 main-hand attack and 2 spells), but you have 2.',
        ]);
        expect(issues(addSpell(updateTurn(fighter, { actionSurge: true })))).toEqual([]);
    });

    test('a turn of spells alone is valid, even without an off-hand weapon', () => {
        const warlock = PRESETS.find((preset) => preset.id === 'agonising-warlock-5');

        expect(warlock && issues(warlock.build)).toEqual([]);
    });
});

describe('saving-throw spells in the turn', () => {
    const WARLOCK = PRESETS.find((preset) => preset.id === 'agonising-warlock-5')!.build;

    test('a turn of only saves is blocked for now; a save next to an attack runs', () => {
        const saveOnly = setSpell(WARLOCK, 'attack-1', 'custom_save');
        const mixed = setSpell(addSpell(updateTurn(WARLOCK, { actionSurge: true })), 'attack-2', 'custom_save');

        expect(messages(issues(saveOnly))).toEqual([
            'Add a weapon attack or a spell attack too: results for turns of only saving throws ' +
                'are coming in the next update.',
        ]);
        expect(issues(mixed)).toEqual([]);
    });

    test("the target's save bonuses must be from -10 to +30", () => {
        const scenario = updateTargetSave(updateTargetSave(DEFAULT_SCENARIO, 'dexterity', 31), 'charisma', -11);

        expect(messages(issues(ROGUE, scenario))).toEqual([
            "The target's Dexterity save bonus must be from -10 to +30.",
            "The target's Charisma save bonus must be from -10 to +30.",
        ]);
        const limits = updateTargetSave(updateTargetSave(DEFAULT_SCENARIO, 'strength', 30), 'wisdom', -10);
        expect(issues(ROGUE, limits)).toEqual([]);
        expect(messages(issues(ROGUE, updateTargetSave(DEFAULT_SCENARIO, 'wisdom', 1.5)))).toHaveLength(1);
    });
});

describe('run settings', () => {
    test('rejects a non-integer seed and an AC outside 1-36', () => {
        const found = issues(
            ROGUE,
            { ...DEFAULT_SCENARIO, targetAc: 0 },
            { iterations: 10, seed: '4.2' },
        );
        expect(messages(found)).toEqual([
            'Target AC must be from 1 to 36.',
            'Seed must be a whole number, or blank for a random run.',
        ]);
        const tooHigh = issues(ROGUE, { ...DEFAULT_SCENARIO, targetAc: 37 });
        expect(messages(tooHigh)).toEqual(['Target AC must be from 1 to 36.']);
        expect(issues(ROGUE, { ...DEFAULT_SCENARIO, targetAc: 36 })).toEqual([]);
    });

    test('accepts a blank seed', () => {
        expect(issues(ROGUE, DEFAULT_SCENARIO, { iterations: 10, seed: '' })).toEqual([]);
    });
});
