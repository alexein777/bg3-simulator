import itertools
from collections.abc import Iterable
from random import Random

import pytest

from bg3sim.domain.damages import DamageContribution, DamageResult
from bg3sim.domain.defenses import DamageDefenses
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.types import DamageType
from bg3sim.engine.defenses import (
    DEFENSE_SOURCES,
    DamageTaken,
    apply_defenses,
    damage_taken,
    defend_attack,
    taken_amount,
)
from tests.support import SNEAK_ATTACK_SOURCE, source

FIRE = DamageType.FIRE
SLASHING = DamageType.SLASHING
PIERCING = DamageType.PIERCING

LONGSWORD = source('Longsword', SourceKind.WEAPON)
STRENGTH = source('Strength', SourceKind.ATTRIBUTE)
FLAMING = source('Flaming', SourceKind.ITEM)
GREAT_WEAPON_MASTER = source('Great Weapon Master', SourceKind.FEAT)


def hit(*parts: tuple[SourceRef, DamageType, int]) -> list[DamageContribution]:
    return [
        DamageContribution(source=src, damage_type=damage_type, amount=amount)
        for src, damage_type, amount in parts
    ]


def amounts(contributions: Iterable[DamageContribution]) -> list[int]:
    return [c.amount for c in contributions]


def change(
    taken: DamageTaken, damage_type: DamageType, amount: int
) -> DamageContribution:
    """What a defense adds to an instance: the change to one type's total."""
    return DamageContribution(
        source=DEFENSE_SOURCES[taken, damage_type],
        damage_type=damage_type,
        amount=amount,
    )


@pytest.mark.parametrize(
    ('resistant', 'vulnerable', 'immune', 'expected'),
    [
        (False, False, False, DamageTaken.FULL),
        (True, False, False, DamageTaken.HALF),
        (False, True, False, DamageTaken.DOUBLE),
        (False, False, True, DamageTaken.NONE),
        # BG3: resistance and vulnerability cancel out...
        (True, True, False, DamageTaken.FULL),
        # ...and neither affects immunity.
        (True, False, True, DamageTaken.NONE),
        (False, True, True, DamageTaken.NONE),
        (True, True, True, DamageTaken.NONE),
    ],
)
def test_damage_taken_follows_bg3_precedence(
    resistant: bool, vulnerable: bool, immune: bool, expected: DamageTaken
) -> None:
    def having(flag: bool) -> set[DamageType]:
        return {FIRE} if flag else set()

    defenses = DamageDefenses(
        resistances=having(resistant),
        vulnerabilities=having(vulnerable),
        immunities=having(immune),
    )

    assert damage_taken(defenses, FIRE) is expected
    assert damage_taken(defenses, SLASHING) is DamageTaken.FULL


def test_each_damage_type_is_resolved_separately() -> None:
    # The product owner's example: a sword dipped in fire against a target
    # resistant to slashing and vulnerable to fire. 1d8 rolled 5, +3 Strength,
    # and 1d4 fire rolled 3.
    defenses = DamageDefenses(resistances={SLASHING}, vulnerabilities={FIRE})
    instance = hit(
        (LONGSWORD, SLASHING, 5), (STRENGTH, SLASHING, 3), (FLAMING, FIRE, 3)
    )

    taken = apply_defenses(instance, defenses)

    # The rolls stay; slashing 8 -> 4 and fire 3 -> 6 follow as changes.
    assert taken == [
        *instance,
        change(DamageTaken.HALF, SLASHING, -4),
        change(DamageTaken.DOUBLE, FIRE, +3),
    ]
    assert sum(amounts(taken)) == 4 + 6


def test_resistance_halves_each_type_total_once_rounding_down() -> None:
    defenses = DamageDefenses(resistances={SLASHING})

    # 3 + 3 = 6 -> 3. Halving each part would give 1 + 1.
    both = hit((LONGSWORD, SLASHING, 3), (STRENGTH, SLASHING, 3))
    assert apply_defenses(both, defenses)[-1] == change(DamageTaken.HALF, SLASHING, -3)
    # 7 -> 3, 1 -> 0.
    assert sum(amounts(apply_defenses(hit((LONGSWORD, SLASHING, 7)), defenses))) == 3
    assert sum(amounts(apply_defenses(hit((LONGSWORD, SLASHING, 1)), defenses))) == 0


def test_immunity_cancels_the_whole_type_and_leaves_others_alone() -> None:
    defenses = DamageDefenses(immunities={FIRE})
    instance = hit((LONGSWORD, SLASHING, 6), (FLAMING, FIRE, 4), (STRENGTH, FIRE, 1))

    taken = apply_defenses(instance, defenses)

    assert taken == [*instance, change(DamageTaken.NONE, FIRE, -5)]
    assert taken[-1].source.name == 'Immunity: fire'


def test_a_type_with_no_damage_to_change_adds_nothing() -> None:
    instance = hit((LONGSWORD, SLASHING, 0), (FLAMING, FIRE, 4))
    defenses = DamageDefenses(resistances={SLASHING}, immunities={PIERCING})

    assert apply_defenses(instance, defenses) == instance


@pytest.mark.parametrize(
    ('taken', 'name'),
    [
        (DamageTaken.HALF, 'Resistance: piercing'),
        (DamageTaken.DOUBLE, 'Vulnerability: piercing'),
        (DamageTaken.NONE, 'Immunity: piercing'),
    ],
)
def test_each_defense_has_one_condition_source_per_damage_type(
    taken: DamageTaken, name: str
) -> None:
    defense_source = DEFENSE_SOURCES[taken, PIERCING]

    assert defense_source == SourceRef(kind=SourceKind.CONDITION, name=name)
    assert len(DEFENSE_SOURCES) == 3 * (len(DamageType) - 1)
    assert (taken, DamageType.UNTYPED) not in DEFENSE_SOURCES


def test_damage_after_defenses_matches_the_rule_applied_to_each_type_total() -> None:
    # Property check over random instances: the rolls are kept, and each type
    # adds up to the rule applied to its total.
    rng = Random(7)
    types = [SLASHING, PIERCING, FIRE]
    options = [frozenset(), frozenset({SLASHING, FIRE}), frozenset({PIERCING})]
    for resistances, vulnerabilities, immunities in itertools.product(
        options, repeat=3
    ):
        defenses = DamageDefenses(
            resistances=resistances,
            vulnerabilities=vulnerabilities,
            immunities=immunities,
        )
        for _ in range(30):
            instance = hit(
                *(
                    (source(f'Source {i}'), rng.choice(types), rng.randint(0, 15))
                    for i in range(rng.randint(1, 6))
                )
            )

            taken = apply_defenses(instance, defenses)

            assert taken[: len(instance)] == instance
            for damage_type in types:
                total = sum(c.amount for c in instance if c.damage_type == damage_type)
                rule = damage_taken(defenses, damage_type)
                assert sum(
                    c.amount for c in taken if c.damage_type == damage_type
                ) == taken_amount(total, rule)


def test_taken_amount_halves_rounding_down_doubles_or_zeroes() -> None:
    assert [taken_amount(7, taken) for taken in DamageTaken] == [7, 3, 14, 0]


def test_defend_attack_treats_each_rider_as_its_own_damage_instance() -> None:
    # Dagger 1d4 rolled 2, +3 Dexterity, then Sneak Attack 2d6 rolled 7: all
    # piercing, against a target resistant to piercing.
    instance = hit((LONGSWORD, PIERCING, 2), (STRENGTH, PIERCING, 3))
    sneak = hit((SNEAK_ATTACK_SOURCE, PIERCING, 7))
    defenses = DamageDefenses(resistances={PIERCING})

    taken = defend_attack(
        DamageResult(contributions=[*instance, *sneak]), defenses, own_components=2
    )

    # The attack's own 5 -> 2, then Sneak Attack's 7 -> 3. As one instance,
    # 12 would have made 6.
    assert taken.contributions == (
        *instance,
        change(DamageTaken.HALF, PIERCING, -3),
        *sneak,
        change(DamageTaken.HALF, PIERCING, -4),
    )
    assert taken.total == 5


def test_defend_attack_returns_the_same_result_when_nothing_changes() -> None:
    damage = DamageResult(contributions=hit((LONGSWORD, PIERCING, 5)))

    assert defend_attack(damage, DamageDefenses(), own_components=1) is damage
    assert defend_attack(damage, DamageDefenses(immunities={FIRE}), 1) is damage
    miss = DamageResult()
    assert defend_attack(miss, DamageDefenses(immunities={FIRE}), 1) is miss
