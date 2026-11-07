import pytest

from bg3sim.domain.attacks import (
    AttackBonus,
    AttackBonusComponent,
    AttackBonusRollContribution,
    AttackBonusRollResult,
    AttackProfile,
    AttackRollResult,
)
from bg3sim.domain.dice import DicePool
from bg3sim.domain.exceptions import InvalidInputError
from bg3sim.domain.types import HitOutcome
from tests.support import attack_profile, attack_result, sneak_attack, source


@pytest.mark.parametrize('crit_min', [0, 21])
def test_attack_profile_rejects_crit_min_outside_d20_range(crit_min: int) -> None:
    valid = attack_profile()
    with pytest.raises(InvalidInputError, match=r'crit_min must be in \[1, 20\]'):
        AttackProfile(
            name='Invalid Crit Min',
            attack_bonus=valid.attack_bonus,
            damage=valid.damage,
            crit_min=crit_min,
        )


def test_attack_profile_once_per_turn_damage_defaults_to_none() -> None:
    assert attack_profile().once_per_turn_damage == ()


def test_attack_profile_stores_once_per_turn_damage_as_a_tuple() -> None:
    riders = [sneak_attack()]
    profile = attack_profile(once_per_turn_damage=riders)
    riders.clear()

    assert profile.once_per_turn_damage == (sneak_attack(),)


def test_attack_profile_rejects_duplicate_once_per_turn_sources() -> None:
    with pytest.raises(
        InvalidInputError, match='once_per_turn_damage sources must be unique'
    ):
        attack_profile(once_per_turn_damage=[sneak_attack(), sneak_attack('3d6')])


def test_attack_bonus_component_requires_dice_or_non_zero_flat() -> None:
    with pytest.raises(
        InvalidInputError,
        match='AttackBonusComponent must have dice or non-zero flat bonus',
    ):
        AttackBonusComponent(source=source())


def test_attack_bonus_component_allows_flat_pool_or_negative_flat() -> None:
    pool = DicePool.from_label('1d4')

    assert AttackBonusComponent(source=source(), flat=3).pool is None
    assert AttackBonusComponent(source=source(), pool=pool).flat == 0
    assert AttackBonusComponent(source=source(), flat=-1).flat == -1


def test_attack_bonus_requires_components_and_stores_a_tuple() -> None:
    with pytest.raises(
        InvalidInputError, match='AttackBonus must have at least one component'
    ):
        AttackBonus(components=())

    component = AttackBonusComponent(source=source(), flat=2)
    components = [component]
    bonus = AttackBonus(components=components)
    components.clear()

    assert bonus.components == (component,)


def test_attack_bonus_flat_constructor() -> None:
    src = source('Flat Bonus Source')
    bonus = AttackBonus.flat(value=4, source=src)

    assert bonus.components == (AttackBonusComponent(source=src, flat=4),)


def test_attack_bonus_pool_constructor() -> None:
    src = source('Pool Bonus Source')
    pool = DicePool.from_label('1d6')
    bonus = AttackBonus.pool(pool=pool, source=src)

    assert bonus.components == (AttackBonusComponent(source=src, pool=pool),)


def test_attack_bonus_roll_result_total_is_sum_of_contributions() -> None:
    result = AttackBonusRollResult(
        contributions=[
            AttackBonusRollContribution(source=source('DEX'), amount=4),
            AttackBonusRollContribution(source=source('Bless'), amount=3),
        ]
    )

    assert result.total == 7
    assert AttackBonusRollResult().total == 0


@pytest.mark.parametrize('natural_roll', [0, 21])
def test_attack_roll_result_rejects_impossible_natural_roll(natural_roll: int) -> None:
    with pytest.raises(InvalidInputError, match=r'natural_roll must be in \[1, 20\]'):
        AttackRollResult(
            natural_roll=natural_roll,
            bonus_result=AttackBonusRollResult(),
            hit_outcome=HitOutcome.MISS,
        )


def test_attack_roll_result_total_adds_bonus_to_natural_roll() -> None:
    roll = AttackRollResult(
        natural_roll=12,
        bonus_result=AttackBonusRollResult(
            contributions=[AttackBonusRollContribution(source=source(), amount=5)]
        ),
        hit_outcome=HitOutcome.HIT,
    )

    assert roll.total == 17


def test_attack_result_exposes_outcome_and_damage() -> None:
    result = attack_result(9, outcome=HitOutcome.CRIT)

    assert result.hit_outcome == HitOutcome.CRIT
    assert result.total_damage == 9
