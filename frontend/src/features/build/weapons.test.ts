import { describe, expect, test } from 'vitest';

import { WEAPONS, isRanged, weaponById, weaponProperties } from './weapons';

describe('weapon catalog', () => {
    test('has unique ids and valid dice labels', () => {
        const ids = WEAPONS.map((w) => w.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const w of WEAPONS) {
            expect(w.dice).toMatch(/^\d+d(4|6|8|10|12)$/);
            if (w.versatileDice !== null) {
                expect(w.versatileDice).toMatch(/^\d+d(4|6|8|10|12)$/);
            }
        }
    });

    test('keeps properties consistent', () => {
        for (const w of WEAPONS) {
            // Versatile weapons are one-handed by definition; heavy hitters aren't light.
            if (w.versatileDice !== null) {
                expect(w.twoHanded).toBe(false);
            }
            if (w.twoHanded) {
                expect(w.light).toBe(false);
            }
        }
    });

    test('marks the BG3 finesse weapons', () => {
        const finesse = WEAPONS.filter((w) => w.finesse).map((w) => w.id);
        expect(finesse).toEqual(['dagger', 'rapier', 'scimitar', 'shortsword']);
    });

    test('lists known BG3 stats', () => {
        expect(weaponById('greatsword')).toMatchObject({
            dice: '2d6',
            damageType: 'slashing',
            twoHanded: true,
        });
        expect(weaponById('longsword')).toMatchObject({ dice: '1d8', versatileDice: '1d10' });
        expect(weaponById('hand_crossbow')).toMatchObject({ dice: '1d6', light: true });
    });
});

test('weaponById rejects unknown ids', () => {
    expect(() => weaponById('lightsaber')).toThrow('Unknown weapon: lightsaber');
});

test('isRanged covers both ranged categories only', () => {
    expect(isRanged(weaponById('shortbow'))).toBe(true);
    expect(isRanged(weaponById('heavy_crossbow'))).toBe(true);
    expect(isRanged(weaponById('javelin'))).toBe(false);
});

test('weaponProperties describes a weapon briefly', () => {
    expect(weaponProperties(weaponById('dagger'))).toBe('Finesse, Light');
    expect(weaponProperties(weaponById('longsword'))).toBe('Versatile (1d10)');
    expect(weaponProperties(weaponById('longbow'))).toBe('Two-handed, Ranged');
    expect(weaponProperties(weaponById('mace'))).toBe('');
});
