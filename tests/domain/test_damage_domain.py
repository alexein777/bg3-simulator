import pytest

from bg3sim.domain.damage import DamageComponent, DamageProfile
from bg3sim.domain.dice import Die, DicePool


def test_damage_profile_requires_components() -> None:
    with pytest.raises(ValueError, match='DamageProfile must have at least one component'):
        DamageProfile(components=[])


def test_damage_profile_defaults() -> None:
    pool = DicePool(die=Die(6), count=2)
    component = DamageComponent(pool=pool)

    assert component.flat_bonus == 0
    assert component.damage_type == 'untyped'