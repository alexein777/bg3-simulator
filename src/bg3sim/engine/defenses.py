"""
How a target's resistances, vulnerabilities and immunities change the damage
an attack rolled (BG3 rules, see docs/rules/mechanics.md).

This is the last step of damage. It takes rolled amounts and rolls nothing, so
it never changes the dice a run rolls. ``resolve_attack`` calls
``defend_attack`` after ``roll_damage`` when the target has any defenses.
"""

from collections.abc import Sequence
from enum import Enum
from typing import assert_never

from bg3sim.domain.damages import DamageContribution, DamageResult
from bg3sim.domain.defenses import DamageDefenses
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.types import DamageType


class DamageTaken(Enum):
    """How much of one damage type a target takes."""

    FULL = 'full'
    HALF = 'half'
    DOUBLE = 'double'
    NONE = 'none'


_DEFENSE_NAMES = {
    DamageTaken.HALF: 'Resistance',
    DamageTaken.DOUBLE: 'Vulnerability',
    DamageTaken.NONE: 'Immunity',
}

# One source per defense and damage type, e.g. "Resistance: slashing". The UI
# tells these rows apart by their CONDITION kind, which its own damage never
# uses. They're created once: per-source totals key on the object (TurnStats).
DEFENSE_SOURCES: dict[tuple[DamageTaken, DamageType], SourceRef] = {
    (taken, damage_type): SourceRef(
        kind=SourceKind.CONDITION, name=f'{name}: {damage_type.value}'
    )
    for taken, name in _DEFENSE_NAMES.items()
    for damage_type in DamageType
    if damage_type is not DamageType.UNTYPED
}


def damage_taken(defenses: DamageDefenses, damage_type: DamageType) -> DamageTaken:
    """
    BG3: immunity beats everything; resistance and vulnerability to the same
    type cancel out. Several sources of one property don't stack, which sets
    give for free.
    """
    if damage_type in defenses.immunities:
        return DamageTaken.NONE

    resistant = damage_type in defenses.resistances
    vulnerable = damage_type in defenses.vulnerabilities
    if resistant == vulnerable:
        return DamageTaken.FULL

    return DamageTaken.HALF if resistant else DamageTaken.DOUBLE


def taken_amount(total: int, taken: DamageTaken) -> int:
    """A damage type's total after the defense: halved rounding down, and so on."""
    match taken:
        case DamageTaken.FULL:
            return total
        case DamageTaken.HALF:
            return total // 2
        case DamageTaken.DOUBLE:
            return total * 2
        case DamageTaken.NONE:
            return 0
        case _:
            assert_never(taken)


def apply_defenses(
    instance: Sequence[DamageContribution], defenses: DamageDefenses
) -> list[DamageContribution]:
    """
    One damage instance after the target's defenses.

    Each damage type's total in the instance changes once, not each
    contribution on its own: resisted 3 + 3 makes 3, not 1 + 1. The rolled
    contributions are kept as they are. A contribution per changed type follows
    them, from that type's defense source (e.g. "Resistance: slashing"), with
    the change: negative for resistance and immunity, positive for
    vulnerability. So the result adds up to the damage taken, and the damage
    breakdown shows what each source rolled and what each defense changed.
    """
    totals: dict[DamageType, int] = {}
    for contribution in instance:
        damage_type = contribution.damage_type
        totals[damage_type] = totals.get(damage_type, 0) + contribution.amount

    changes = []
    for damage_type, total in totals.items():
        taken = damage_taken(defenses, damage_type)
        change = taken_amount(total, taken) - total
        if change:
            changes.append(
                DamageContribution(
                    source=DEFENSE_SOURCES[taken, damage_type],
                    damage_type=damage_type,
                    amount=change,
                )
            )

    return [*instance, *changes]


def defend_attack(
    damage: DamageResult, defenses: DamageDefenses, own_components: int
) -> DamageResult:
    """
    ``damage`` from one attack, after the target's defenses.

    Its first ``own_components`` contributions are the attack's own damage
    (weapon dice, modifiers, extra damage): one damage instance. Each later
    contribution is a once-per-turn rider such as Sneak Attack, and is its own
    instance: in BG3, Sneak Attack used as the post-hit reaction is a separate
    damage source. Without any change, ``damage`` itself is returned.
    """
    contributions = damage.contributions
    instances = [contributions[:own_components]] + [
        (rider,) for rider in contributions[own_components:]
    ]
    defended = [
        contribution
        for instance in instances
        for contribution in apply_defenses(instance, defenses)
    ]
    if len(defended) == len(contributions):
        return damage

    return DamageResult(contributions=defended)
