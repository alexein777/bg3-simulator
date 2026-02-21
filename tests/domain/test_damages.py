import pytest

from bg3sim.domain.damages import DamageComponent, DamageProfile
from bg3sim.domain.dice import AppliedPoolModifier, DicePool, Die, PoolRollModifier
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.types import DamageType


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
        ValueError, match='DamageProfile must have at least one component'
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
