import pytest

from bg3sim.domain.damages import DamageComponent, DamageProfile
from bg3sim.domain.dice import AppliedPoolModifier, DicePool, Die, PoolRollModifier
from bg3sim.domain.exceptions import InvalidInputError
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.types import DamageType


def test_damage_component_requires_pool_or_flat_bonus() -> None:
    source = SourceRef(kind=SourceKind.WEAPON, name='Test Sword')

    with pytest.raises(
        InvalidInputError,
        match='DamageComponent must have either a dice pool or a positive flat bonus',
    ):
        DamageComponent(source=source)


def test_damage_component_allows_pool_only() -> None:
    pool = DicePool(die=Die(6), count=2)
    source = SourceRef(kind=SourceKind.WEAPON, name='Test Sword')

    component = DamageComponent(pool=pool, source=source)

    assert component.pool == pool
    assert component.flat_bonus == 0


def test_damage_component_allows_flat_bonus_only() -> None:
    source = SourceRef(kind=SourceKind.WEAPON, name='Test Sword')

    component = DamageComponent(flat_bonus=5, source=source)

    assert component.pool is None
    assert component.flat_bonus == 5


def test_damage_component_dice_modifiers_derived_from_applied_modifiers(mocker) -> None:
    pool = DicePool(die=Die(6), count=2)
    source = SourceRef(kind=SourceKind.WEAPON, name='Test Sword')

    # Create some mock modifiers
    mod1 = AppliedPoolModifier(
        source=SourceRef(kind=SourceKind.SPELL, name='Magic Weapon'),
        modifier=mocker.Mock(spec=PoolRollModifier),
    )
    mod2 = AppliedPoolModifier(
        source=SourceRef(kind=SourceKind.FEAT, name='Brutal Critical'),
        modifier=mocker.Mock(spec=PoolRollModifier),
    )

    component = DamageComponent(
        pool=pool,
        source=source,
        applied_modifiers=[mod1, mod2],
    )

    assert len(component.dice_modifiers) == 2
    assert component.dice_modifiers == (mod1.modifier, mod2.modifier)


def test_damage_profile_requires_components() -> None:
    with pytest.raises(
        InvalidInputError, match='DamageProfile must have at least one component'
    ):
        DamageProfile(components=[])


def test_damage_profile_defaults() -> None:
    pool = DicePool(die=Die(6), count=2)
    source = SourceRef(kind=SourceKind.WEAPON, name='Test Sword')
    component = DamageComponent(pool=pool, source=source)

    assert component.flat_bonus == 0
    assert component.damage_type == DamageType.UNTYPED
    assert component.applied_modifiers == ()
    assert component.dice_modifiers == ()
