import pytest

from bg3sim.domain.damages import DamageComponent, DamageProfile
from bg3sim.domain.dice import DicePool, Die
from bg3sim.domain.sources import SourceKind, SourceRef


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
    assert component.damage_type == 'untyped'
