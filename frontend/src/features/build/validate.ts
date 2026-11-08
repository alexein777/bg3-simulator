// Everything that blocks a run, in plain language. An issue with an attackId
// is shown on that attack's card as well as in the run panel.
import type { Build, RunSettings, Scenario } from './model';
import { offHandWeapon, turnResources } from './model';
import { parseSeed } from './compile';
import { MAX_ABILITY_SCORE, MAX_LEVEL, MIN_ABILITY_SCORE, MIN_LEVEL } from './rules';
import { weaponById } from './weapons';

export type BuildIssue = {
    message: string;
    attackId?: string;
};

function inRange(value: number, min: number, max: number): boolean {
    return Number.isInteger(value) && value >= min && value <= max;
}

function characterIssues(build: Build): BuildIssue[] {
    const { level, strength, dexterity } = build.character;
    const issues: BuildIssue[] = [];
    if (!inRange(level, MIN_LEVEL, MAX_LEVEL)) {
        issues.push({ message: `Level must be from ${MIN_LEVEL} to ${MAX_LEVEL}.` });
    }
    for (const [label, score] of [
        ['Strength', strength],
        ['Dexterity', dexterity],
    ] as const) {
        if (!inRange(score, MIN_ABILITY_SCORE, MAX_ABILITY_SCORE)) {
            issues.push({
                message: `${label} must be from ${MIN_ABILITY_SCORE} to ${MAX_ABILITY_SCORE}.`,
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
    if (offHandWeapon(build) === null) {
        for (const attack of attacks.filter((a) => a.hand === 'off')) {
            issues.push({
                message: 'Off-hand attacks need a weapon in your off hand.',
                attackId: attack.id,
            });
        }
    }

    const resources = turnResources(build);
    if (resources.usedActionAttacks > resources.actionAttacks) {
        issues.push({
            message: `You planned ${resources.usedActionAttacks} main-hand attacks, but your actions allow ${resources.actionAttacks}.`,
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
    if (!inRange(scenario.targetAc, 1, 40)) {
        issues.push({ message: 'Target AC must be from 1 to 40.' });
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
