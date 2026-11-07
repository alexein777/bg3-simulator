import pytest
from pytest_mock import MockerFixture

from bg3sim.domain.damages import (
    DamageComponent,
    DamageContribution,
    DamageProfile,
    DamageResult,
)
from bg3sim.domain.dice import AppliedPoolModifier, DicePool, Die, PoolRollModifier
from bg3sim.domain.exceptions import InvalidInputError
from bg3sim.domain.sources import SourceKind
from bg3sim.domain.types import DamageType
from tests.support import source

SWORD = source('Test Sword', SourceKind.WEAPON)


def test_damage_component_requires_pool_or_positive_flat_bonus() -> None:
    message = 'DamageComponent must have either a dice pool or a positive flat bonus'
    with pytest.raises(InvalidInputError, match=message):
        DamageComponent(source=SWORD)

    with pytest.raises(InvalidInputError, match=message):
        DamageComponent(source=SWORD, flat_bonus=-2)


def test_damage_component_allows_pool_only() -> None:
    pool = DicePool(die=Die(6), count=2)
    component = DamageComponent(pool=pool, source=SWORD)

    assert component.pool == pool
    assert component.flat_bonus == 0


def test_damage_component_allows_flat_bonus_only() -> None:
    component = DamageComponent(flat_bonus=5, source=SWORD)

    assert component.pool is None
    assert component.flat_bonus == 5


def test_damage_component_allows_negative_flat_with_pool() -> None:
    component = DamageComponent(
        pool=DicePool.from_label('1d4'), flat_bonus=-1, source=SWORD
    )

    assert component.flat_bonus == -1


def test_damage_component_dice_modifiers_follow_applied_modifiers(
    mocker: MockerFixture,
) -> None:
    mod1 = AppliedPoolModifier(
        source=source('Magic Weapon', SourceKind.SPELL),
        modifier=mocker.Mock(spec=PoolRollModifier),
    )
    mod2 = AppliedPoolModifier(
        source=source('Savage Attacker', SourceKind.FEAT),
        modifier=mocker.Mock(spec=PoolRollModifier),
    )

    component = DamageComponent(
        pool=DicePool(die=Die(6), count=2),
        source=SWORD,
        applied_modifiers=[mod1, mod2],
    )

    assert component.applied_modifiers == (mod1, mod2)
    assert component.dice_modifiers == (mod1.modifier, mod2.modifier)


def test_damage_component_rejects_modifiers_without_pool(mocker: MockerFixture) -> None:
    modifier = AppliedPoolModifier(
        source=source('Great Weapon Fighting', SourceKind.CLASS_FEATURE),
        modifier=mocker.Mock(spec=PoolRollModifier),
    )

    with pytest.raises(InvalidInputError, match='Dice modifiers require a dice pool'):
        DamageComponent(source=SWORD, flat_bonus=3, applied_modifiers=[modifier])


def test_damage_component_defaults() -> None:
    component = DamageComponent(pool=DicePool(die=Die(6), count=2), source=SWORD)

    assert component.flat_bonus == 0
    assert component.damage_type == DamageType.UNTYPED
    assert component.applied_modifiers == ()
    assert component.dice_modifiers == ()


def test_damage_profile_requires_components_and_stores_a_tuple() -> None:
    with pytest.raises(
        InvalidInputError, match='DamageProfile must have at least one component'
    ):
        DamageProfile(components=[])

    component = DamageComponent(flat_bonus=1, source=SWORD)
    assert DamageProfile(components=[component]).components == (component,)


def test_damage_result_total_is_sum_of_contributions() -> None:
    result = DamageResult(
        contributions=[
            DamageContribution(source=SWORD, damage_type=DamageType.SLASHING, amount=7),
            DamageContribution(
                source=source('Flame Blade'), damage_type=DamageType.FIRE, amount=4
            ),
        ]
    )

    assert result.total == 11
    assert DamageResult().total == 0
