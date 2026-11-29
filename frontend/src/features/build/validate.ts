// Everything that blocks a run, in plain language. An issue with an attackId
// is shown on that attack's card as well as in the run panel.
import type { Build, RunSettings, Scenario } from './model';
import { makesAttackRolls, offHandWeapon, turnResources } from './model';
import { parseSeed } from './compile';
import {
    ABILITIES,
    ABILITY_NAMES,
    MAX_ABILITY_SCORE,
    MAX_LEVEL,
    MAX_SAVE_BONUS,
    MAX_TARGET_AC,
    MIN_ABILITY_SCORE,
    MIN_LEVEL,
    MIN_SAVE_BONUS,
    MIN_TARGET_AC,
} from './rules';
import { weaponById } from './weapons';

export type BuildIssue = {
    message: string;
    attackId?: string;
};

/** "1 spell", "2 spells". */
function count(n: number, noun: string): string {
    return `${n} ${noun}${n === 1 ? '' : 's'}`;
}

function inRange(value: number, min: number, max: number): boolean {
    return Number.isInteger(value) && value >= min && value <= max;
}

function characterIssues(build: Build): BuildIssue[] {
    const { level, abilities } = build.character;
    const issues: BuildIssue[] = [];
    if (!inRange(level, MIN_LEVEL, MAX_LEVEL)) {
        issues.push({ message: `Level must be from ${MIN_LEVEL} to ${MAX_LEVEL}.` });
    }
    for (const ability of ABILITIES) {
        if (!inRange(abilities[ability], MIN_ABILITY_SCORE, MAX_ABILITY_SCORE)) {
            issues.push({
                message: `${ABILITY_NAMES[ability]} must be from ${MIN_ABILITY_SCORE} to ${MAX_ABILITY_SCORE}.`,
            });
        }
    }
    return issues;
}

function equipmentIssues(build: Build): BuildIssue[] {
    const main = weaponById(build.mainHand.weaponId);
    const offSlot = offHandWeapon(build);
    const off = offSlot ? weaponById(offSlot.weaponId) : null;

    if (main.twoHanded && build.offHand.kind !== 'empty') {
        return [{ message: `${main.name} needs both hands. Empty your off hand.` }];
    }
    if (off?.twoHanded) {
        return [{ message: `${off.name} is two-handed and can't be held in the off hand.` }];
    }
    if (off && !build.character.feats.dualWielder && !(main.light && off.light)) {
        return [
            {
                message:
                    'Dual-wielding needs Light weapons in both hands, or the Dual Wielder feat.',
            },
        ];
    }
    return [];
}

function turnIssues(build: Build): BuildIssue[] {
    const { attacks } = build.turn;
    if (attacks.length === 0) {
        return [{ message: 'Add at least one attack to your turn.' }];
    }

    const issues: BuildIssue[] = [];
    // Temporary (S11c): a turn of only saves has no attack rolls, so its hit
    // and crit rates are empty, which the results can't show until S11d.
    if (!attacks.some(makesAttackRolls)) {
        issues.push({
            message:
                'Add a weapon attack or a spell attack too: results for turns of only ' +
                'saving throws are coming in the next update.',
        });
    }
    if (offHandWeapon(build) === null) {
        for (const attack of attacks.filter((a) => a.kind === 'weapon' && a.hand === 'off')) {
            issues.push({
                message: 'Off-hand attacks need a weapon in your off hand.',
                attackId: attack.id,
            });
        }
    }

    const resources = turnResources(build);
    if (resources.usedActionAttacks > resources.actionAttacks) {
        issues.push({
            message:
                resources.spells === 0
                    ? `You planned ${resources.usedActionAttacks} main-hand attacks, but your actions allow ${resources.actionAttacks}.`
                    : `Your turn needs ${count(resources.usedActions, 'action')} ` +
                      `(${count(resources.mainHandAttacks, 'main-hand attack')} and ` +
                      `${count(resources.spells, 'spell')}), but you have ${resources.actions}.`,
        });
    }
    if (resources.usedBonusActions > resources.bonusActions) {
        issues.push({
            message: `You planned ${resources.usedBonusActions} off-hand attacks, but you have ${resources.bonusActions} bonus action(s).`,
        });
    }
    return issues;
}

function runIssues(scenario: Scenario, settings: RunSettings): BuildIssue[] {
    const issues: BuildIssue[] = [];
    if (!inRange(scenario.targetAc, MIN_TARGET_AC, MAX_TARGET_AC)) {
        issues.push({ message: `Target AC must be from ${MIN_TARGET_AC} to ${MAX_TARGET_AC}.` });
    }
    for (const ability of ABILITIES) {
        if (!inRange(scenario.saves[ability], MIN_SAVE_BONUS, MAX_SAVE_BONUS)) {
            issues.push({
                message: `The target's ${ABILITY_NAMES[ability]} save bonus must be from ${MIN_SAVE_BONUS} to +${MAX_SAVE_BONUS}.`,
            });
        }
    }
    try {
        parseSeed(settings.seed);
    } catch {
        issues.push({ message: 'Seed must be a whole number, or blank for a random run.' });
    }
    return issues;
}

export function validateSimulation(
    build: Build,
    scenario: Scenario,
    settings: RunSettings,
): BuildIssue[] {
    return [
        ...characterIssues(build),
        ...equipmentIssues(build),
        ...turnIssues(build),
        ...runIssues(scenario, settings),
    ];
}
