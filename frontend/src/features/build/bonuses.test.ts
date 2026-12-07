import { describe, expect, test } from 'vitest';

import { attackBonusTexts, groupTexts, rollLabel } from './bonuses';
import { setSpell, updateMainHand, updateSpellBonuses, updateWeaponBonuses, type Build } from './model';
import { AGONISING_WARLOCK, THIEF_ROGUE } from './presets';

const ROGUE = THIEF_ROGUE.build;

/** A build with one bonus of each kind, some named, and one row that adds nothing. */
function geared(build: Build): Build {
    const flameBlade = updateMainHand(build, {
        extraDamage: [{ name: 'Flame blade', count: 1, die: 'd4', flat: 0, damageType: 'fire' }],
    });
    const weapons = updateWeaponBonuses(flameBlade, {
        toHit: [
            { name: '', count: 0, die: 'd4', flat: 1 },
            { name: 'Nothing', count: 0, die: 'd20', flat: 0 },
        ],
        extraDamage: [{ name: '', count: 0, die: 'd4', flat: 2, damageType: 'radiant' }],
    });
    return updateSpellBonuses(weapons, {
        toHit: [{ name: 'Arcane Acuity', count: 0, die: 'd4', flat: 3 }],
        saveDc: [
            { name: 'Arcane Acuity', flat: 3 },
            { name: 'Nothing', flat: 0 },
        ],
        extraDamage: [{ name: 'Staff of Fire', count: 2, die: 'd6', flat: 1, damageType: 'fire' }],
    });
}

describe('bonus texts', () => {
    test('a roll reads as dice plus its flat amount', () => {
        expect(rollLabel({ count: 2, die: 'd6', flat: 3 })).toBe('2d6 + 3');
        expect(rollLabel({ count: 1, die: 'd20', flat: 0 })).toBe('1d20');
        expect(rollLabel({ count: 0, die: 'd4', flat: 3 })).toBe('3');
    });

    test("a weapon attack lists its weapon's extra damage and the weapon bonuses, leaving out empty rows", () => {
        const build = geared(ROGUE);
        const [main, off] = build.turn.attacks;

        expect(attackBonusTexts(build, main)).toEqual(['+1 to hit', 'Flame blade +1d4 fire', '+2 radiant']);
        // The off hand has its own weapon, without the main hand's extra damage.
        expect(attackBonusTexts(build, off)).toEqual(['+1 to hit', '+2 radiant']);
    });

    test('a spell attack lists the spell bonuses; a save spell only its DC bonuses', () => {
        const build = geared(AGONISING_WARLOCK.build);
        const [blast] = build.turn.attacks;

        expect(attackBonusTexts(build, blast)).toEqual(['Arcane Acuity +3 to hit', 'Staff of Fire +2d6 + 1 fire']);
        const fireball = setSpell(build, blast.id, 'fireball');
        expect(attackBonusTexts(fireball, fireball.turn.attacks[0])).toEqual(['Arcane Acuity +3 save DC']);
    });

    test('a group lists every bonus, and none without any', () => {
        const build = geared(AGONISING_WARLOCK.build);

        expect(groupTexts(build.bonuses.spells, build.bonuses.spells.saveDc)).toEqual([
            'Arcane Acuity +3 to hit',
            'Arcane Acuity +3 save DC',
            'Staff of Fire +2d6 + 1 fire',
        ]);
        expect(groupTexts(AGONISING_WARLOCK.build.bonuses.weapons)).toEqual([]);
        expect(attackBonusTexts(ROGUE, ROGUE.turn.attacks[0])).toEqual([]);
    });
});
