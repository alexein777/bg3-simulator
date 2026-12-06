"""
How a saving throw resolves (BG3 rules, see docs/rules/mechanics.md, "Saving
throws"): the target rolls d20 + its bonus against the DC. A failure takes the
damage in full, and a success takes half or none of it. The target's defenses
apply after the save (roadmap decision D17).
"""

from collections.abc import Sequence

from bg3sim.domain.damages import DamageContribution, DamageResult
from bg3sim.domain.defenses import DamageDefenses
from bg3sim.domain.random_source import RandomSource
from bg3sim.domain.saves import SaveOnSuccess, SaveProfile, SaveResult, save_succeeds
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.types import DamageType, HitOutcome
from bg3sim.engine.damage import roll_damage
from bg3sim.engine.defenses import DamageTaken, apply_defenses, taken_amount
from bg3sim.engine.rolls import roll_d20_test

# One source per damage type, e.g. "Successful save: fire". Like the defense
# sources, they're CONDITION kind (a change, not damage dealt) and created once,
# since per-source totals key on the object (TurnStats).
SAVE_SOURCES: dict[DamageType, SourceRef] = {
    damage_type: SourceRef(
        kind=SourceKind.CONDITION, name=f'Successful save: {damage_type.value}'
    )
    for damage_type in DamageType
}


def halve_on_save(
    contributions: Sequence[DamageContribution],
) -> list[DamageContribution]:
    """
    ``contributions`` after a successful save that halves them: each damage
    type's total is halved once, rounding down (D17), as resistance does.

    The rolled contributions are kept, and a contribution per damage type
    follows them, from that type's save source, with the (negative) change.
    """
    totals: dict[DamageType, int] = {}
    for contribution in contributions:
        damage_type = contribution.damage_type
        totals[damage_type] = totals.get(damage_type, 0) + contribution.amount

    changes = []
    for damage_type, total in totals.items():
        change = taken_amount(total, DamageTaken.HALF) - total
        if change:
            changes.append(
                DamageContribution(
                    source=SAVE_SOURCES[damage_type],
                    damage_type=damage_type,
                    amount=change,
                )
            )

    return [*contributions, *changes]


def resolve_save(
    rng: RandomSource,
    profile: SaveProfile,
    bonus: int,
    defenses: DamageDefenses = DamageDefenses(),
) -> SaveResult:
    """
    The target rolls its saving throw against ``profile`` with ``bonus``, then
    takes the damage: its d20 first, then the damage dice.

    The dice roll once: saves never crit. A success that takes no damage rolls
    no damage dice. After the save, the target's ``defenses`` apply to the whole
    damage as one instance, so a resisted, saved 13 fire is 13 → 6 → 3.
    """
    natural = roll_d20_test(rng, spec=profile.spec)
    succeeded = save_succeeds(natural, bonus, profile.dc)
    if succeeded and profile.on_success is SaveOnSuccess.NONE:
        damage: list[DamageContribution] = []
    else:
        damage = list(roll_damage(rng, profile.damage, HitOutcome.HIT).contributions)
        if succeeded:
            damage = halve_on_save(damage)
        if defenses:
            damage = apply_defenses(damage, defenses)

    return SaveResult(
        natural_roll=natural,
        bonus=bonus,
        dc=profile.dc,
        damage_result=DamageResult(contributions=damage),
    )
