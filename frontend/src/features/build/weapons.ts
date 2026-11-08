// BG3 base weapons: damage dice, damage type and the properties the simulator
// uses. Source: https://bg3.wiki/wiki/Weapons (accessed 2026-11-08).
// Thrown and reach don't affect damage per turn, so they aren't modeled.
import type { DamageType } from '../../api/types';

export type WeaponCategory = 'simple_melee' | 'martial_melee' | 'simple_ranged' | 'martial_ranged';

export type Weapon = {
    id: string;
    name: string;
    category: WeaponCategory;
    dice: string;
    /** Damage dice when a Versatile weapon is held in both hands. */
    versatileDice: string | null;
    damageType: DamageType;
    finesse: boolean;
    light: boolean;
    twoHanded: boolean;
};

type Flag = 'finesse' | 'light' | 'two_handed';

function weapon(
    id: string,
    name: string,
    category: WeaponCategory,
    dice: string,
    damageType: DamageType,
    flags: Flag[] = [],
    versatileDice: string | null = null,
): Weapon {
    return {
        id,
        name,
        category,
        dice,
        versatileDice,
        damageType,
        finesse: flags.includes('finesse'),
        light: flags.includes('light'),
        twoHanded: flags.includes('two_handed'),
    };
}

export const WEAPONS: readonly Weapon[] = [
    weapon('club', 'Club', 'simple_melee', '1d4', 'bludgeoning', ['light']),
    weapon('dagger', 'Dagger', 'simple_melee', '1d4', 'piercing', ['finesse', 'light']),
    weapon('handaxe', 'Handaxe', 'simple_melee', '1d6', 'slashing', ['light']),
    weapon('javelin', 'Javelin', 'simple_melee', '1d6', 'piercing'),
    weapon('light_hammer', 'Light Hammer', 'simple_melee', '1d4', 'bludgeoning', ['light']),
    weapon('mace', 'Mace', 'simple_melee', '1d6', 'bludgeoning'),
    weapon('sickle', 'Sickle', 'simple_melee', '1d4', 'slashing', ['light']),
    weapon('quarterstaff', 'Quarterstaff', 'simple_melee', '1d6', 'bludgeoning', [], '1d8'),
    weapon('spear', 'Spear', 'simple_melee', '1d6', 'piercing', [], '1d8'),
    weapon('greatclub', 'Greatclub', 'simple_melee', '1d8', 'bludgeoning', ['two_handed']),
    weapon('flail', 'Flail', 'martial_melee', '1d8', 'bludgeoning'),
    weapon('morningstar', 'Morningstar', 'martial_melee', '1d8', 'piercing'),
    weapon('rapier', 'Rapier', 'martial_melee', '1d8', 'piercing', ['finesse']),
    weapon('war_pick', 'War Pick', 'martial_melee', '1d8', 'piercing'),
    weapon('scimitar', 'Scimitar', 'martial_melee', '1d6', 'slashing', ['finesse', 'light']),
    weapon('shortsword', 'Shortsword', 'martial_melee', '1d6', 'piercing', ['finesse', 'light']),
    weapon('battleaxe', 'Battleaxe', 'martial_melee', '1d8', 'slashing', [], '1d10'),
    weapon('longsword', 'Longsword', 'martial_melee', '1d8', 'slashing', [], '1d10'),
    weapon('trident', 'Trident', 'martial_melee', '1d6', 'piercing', [], '1d8'),
    weapon('warhammer', 'Warhammer', 'martial_melee', '1d8', 'bludgeoning', [], '1d10'),
    weapon('glaive', 'Glaive', 'martial_melee', '1d10', 'slashing', ['two_handed']),
    weapon('greataxe', 'Greataxe', 'martial_melee', '1d12', 'slashing', ['two_handed']),
    weapon('greatsword', 'Greatsword', 'martial_melee', '2d6', 'slashing', ['two_handed']),
    weapon('halberd', 'Halberd', 'martial_melee', '1d10', 'slashing', ['two_handed']),
    weapon('maul', 'Maul', 'martial_melee', '2d6', 'bludgeoning', ['two_handed']),
    weapon('pike', 'Pike', 'martial_melee', '1d10', 'piercing', ['two_handed']),
    weapon('light_crossbow', 'Light Crossbow', 'simple_ranged', '1d8', 'piercing', ['two_handed']),
    weapon('shortbow', 'Shortbow', 'simple_ranged', '1d6', 'piercing', ['two_handed']),
    weapon('hand_crossbow', 'Hand Crossbow', 'martial_ranged', '1d6', 'piercing', ['light']),
    weapon('heavy_crossbow', 'Heavy Crossbow', 'martial_ranged', '1d10', 'piercing', ['two_handed']),
    weapon('longbow', 'Longbow', 'martial_ranged', '1d8', 'piercing', ['two_handed']),
];

export const WEAPON_CATEGORY_LABELS: Record<WeaponCategory, string> = {
    simple_melee: 'Simple melee',
    martial_melee: 'Martial melee',
    simple_ranged: 'Simple ranged',
    martial_ranged: 'Martial ranged',
};

const WEAPONS_BY_ID = new Map(WEAPONS.map((w) => [w.id, w]));

export function weaponById(id: string): Weapon {
    const found = WEAPONS_BY_ID.get(id);
    if (!found) {
        throw new Error(`Unknown weapon: ${id}`);
    }
    return found;
}

export function isRanged(w: Weapon): boolean {
    return w.category === 'simple_ranged' || w.category === 'martial_ranged';
}

/** Short property list for the UI, e.g. "Finesse, Light". */
export function weaponProperties(w: Weapon): string {
    const properties = [
        w.finesse ? 'Finesse' : null,
        w.light ? 'Light' : null,
        w.twoHanded ? 'Two-handed' : null,
        w.versatileDice ? `Versatile (${w.versatileDice})` : null,
        isRanged(w) ? 'Ranged' : null,
    ].filter((p): p is string => p !== null);
    return properties.join(', ');
}
