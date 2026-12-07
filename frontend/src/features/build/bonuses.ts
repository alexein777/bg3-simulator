// Bonuses from gear and effects (S12): rolls as typed (dice plus a flat
// amount), and how they read on the attack cards and in the report.
// compile.ts turns them into the request's components.
import {
    isSaveCast,
    weaponSlotFor,
    type AttackBonuses,
    type AttackRollBonus,
    type BonusRoll,
    type Build,
    type ExtraDamage,
    type PlannedAttack,
    type SaveDcBonus,
} from './model';

/** The dice of a roll for the API, e.g. "2d6", or null when it rolls none. */
export function poolLabel(roll: BonusRoll): string | null {
    return roll.count > 0 ? `${roll.count}${roll.die}` : null;
}

/** Whether a roll adds nothing: no dice and no flat amount. Such rows are left out. */
export function isEmptyRoll(roll: BonusRoll): boolean {
    return roll.count === 0 && roll.flat === 0;
}

/** A roll as text: "2d6 + 3", "2d6", "3", or "0". */
export function rollLabel(roll: BonusRoll): string {
    const dice = poolLabel(roll);
    if (dice === null) {
        return String(roll.flat);
    }
    return roll.flat > 0 ? `${dice} + ${roll.flat}` : dice;
}

const named = (name: string, text: string) => (name.trim() ? `${name.trim()} ${text}` : text);

/** e.g. "Arcane Acuity +3 to hit". */
export function toHitText(bonus: AttackRollBonus): string {
    return named(bonus.name, `+${rollLabel(bonus)} to hit`);
}

/** e.g. "Staff of Fire +2d6 fire". */
export function extraDamageText(extra: ExtraDamage): string {
    return named(extra.name, `+${rollLabel(extra)} ${extra.damageType}`);
}

/** e.g. "Arcane Acuity +3 save DC". */
export function saveDcText(bonus: SaveDcBonus): string {
    return named(bonus.name, `+${bonus.flat} save DC`);
}

/** A group's bonuses as short texts, leaving out rows that add nothing. */
export function groupTexts(bonuses: AttackBonuses, saveDc: readonly SaveDcBonus[] = []): string[] {
    return [
        ...bonuses.toHit.filter((bonus) => !isEmptyRoll(bonus)).map(toHitText),
        ...saveDc.filter((bonus) => bonus.flat > 0).map(saveDcText),
        ...bonuses.extraDamage.filter((extra) => !isEmptyRoll(extra)).map(extraDamageText),
    ];
}

/**
 * The bonuses one planned attack gets, as short texts for its card: a weapon
 * attack its weapon's extra damage and the weapon group's bonuses; a spell
 * attack the spell group's; a save spell the spell save DC bonuses.
 */
export function attackBonusTexts(build: Build, attack: PlannedAttack): string[] {
    const { weapons, spells } = build.bonuses;
    if (attack.kind === 'weapon') {
        const own = weaponSlotFor(build, attack.hand)?.extraDamage ?? [];
        return [
            ...weapons.toHit.filter((bonus) => !isEmptyRoll(bonus)).map(toHitText),
            ...[...own, ...weapons.extraDamage].filter((extra) => !isEmptyRoll(extra)).map(extraDamageText),
        ];
    }
    if (isSaveCast(attack)) {
        return spells.saveDc.filter((bonus) => bonus.flat > 0).map(saveDcText);
    }
    return groupTexts(spells);
}
