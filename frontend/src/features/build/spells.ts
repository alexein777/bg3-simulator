// Spells a turn can cast, from bg3.wiki (accessed 2026-11-09; see
// docs/mechanics.md, "Spells"). S9a: cantrips that make a spell attack roll.
import type { DamageType } from '../../api/types';

export type CantripId =
    | 'fire_bolt'
    | 'ray_of_frost'
    | 'bone_chill'
    | 'shocking_grasp'
    | 'thorn_whip'
    | 'eldritch_blast';

export type Cantrip = {
    id: CantripId;
    name: string;
    /** The damage die; each tier adds one (or one beam). */
    die: 'd6' | 'd8' | 'd10';
    damageType: DamageType;
    /** Melee or ranged spell attack, for display. */
    delivery: 'melee' | 'ranged';
    range: string;
    /** 'dice': more dice per tier. 'beams': more beams (attack rolls) per tier. */
    scaling: 'dice' | 'beams';
    /** Something the card should point out, e.g. when advantage applies. */
    note?: string;
};

export const CANTRIPS: readonly Cantrip[] = [
    {
        id: 'fire_bolt',
        name: 'Fire Bolt',
        die: 'd10',
        damageType: 'fire',
        delivery: 'ranged',
        range: '18 m',
        scaling: 'dice',
    },
    {
        id: 'ray_of_frost',
        name: 'Ray of Frost',
        die: 'd8',
        damageType: 'cold',
        delivery: 'ranged',
        range: '18 m',
        scaling: 'dice',
        note: 'Double damage against a Wet target is not modeled.',
    },
    {
        id: 'bone_chill',
        name: 'Bone Chill',
        die: 'd8',
        damageType: 'necrotic',
        delivery: 'ranged',
        range: '18 m',
        scaling: 'dice',
    },
    {
        id: 'shocking_grasp',
        name: 'Shocking Grasp',
        die: 'd8',
        damageType: 'lightning',
        delivery: 'melee',
        range: '1.5 m',
        scaling: 'dice',
        note: 'Has advantage against a target in metal armour: set Advantage if yours wears it.',
    },
    {
        id: 'thorn_whip',
        name: 'Thorn Whip',
        die: 'd6',
        damageType: 'piercing',
        delivery: 'melee',
        range: '9 m',
        scaling: 'dice',
    },
    {
        id: 'eldritch_blast',
        name: 'Eldritch Blast',
        die: 'd10',
        damageType: 'force',
        delivery: 'ranged',
        range: '18 m',
        scaling: 'beams',
    },
];

export const CANTRIP_IDS: readonly CantripId[] = CANTRIPS.map((cantrip) => cantrip.id);

export const DEFAULT_CANTRIP: CantripId = 'fire_bolt';

export function cantripById(id: string): Cantrip {
    const cantrip = CANTRIPS.find((c) => c.id === id);
    if (cantrip === undefined) {
        throw new RangeError(`Unknown cantrip: ${id}`);
    }
    return cantrip;
}

/** BG3: cantrips gain a die (Eldritch Blast a beam) at character level 5 and 10. */
export function cantripTier(characterLevel: number): number {
    return 1 + (characterLevel >= 5 ? 1 : 0) + (characterLevel >= 10 ? 1 : 0);
}

/** What one cast rolls at a character level: the dice per attack roll, and how many attack rolls. */
export function cantripRolls(cantrip: Cantrip, characterLevel: number): { dice: string; attackRolls: number } {
    const tier = cantripTier(characterLevel);
    return cantrip.scaling === 'beams'
        ? { dice: `1${cantrip.die}`, attackRolls: tier }
        : { dice: `${tier}${cantrip.die}`, attackRolls: 1 };
}
