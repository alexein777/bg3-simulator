import pytest

from bg3sim.domain.damages import DamageComponent, DamageProfile
from bg3sim.domain.dice import DicePool, Die
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.types import HitOutcome
from bg3sim.engine.damage import roll_damage
from bg3sim.engine.rng import RNG


@pytest.fixture
def damage_profile():
    """Reusable DamageProfile instance for tests."""
    component1 = DamageComponent(
        pool=DicePool(die=Die(6), count=2),
        source=SourceRef(
            kind=SourceKind.SPELL,
            name='Firebolt',
        ),
        flat_bonus=3,
        damage_type='fire',
    )
    component2 = DamageComponent(
        pool=DicePool(die=Die(8), count=1),
        source=SourceRef(
            kind=SourceKind.SPELL,
            name='Ray of Frost',
        ),
        flat_bonus=0,
        damage_type='cold',
    )
    return DamageProfile(components=[component1, component2])


def test_roll_damage_miss_is_zero(damage_profile) -> None:
    rng = RNG(seed=123)

    res = roll_damage(rng=rng, profile=damage_profile, hit_outcome=HitOutcome.MISS)
    assert res.total == 0
    assert len(res.contributions) == 0


def test_roll_damage_is_positive_and_deterministic(damage_profile) -> None:
    seed = 123
    rng1 = RNG(seed=seed)
    rng2 = RNG(seed=seed)

    res1 = roll_damage(rng=rng1, profile=damage_profile, hit_outcome=HitOutcome.HIT)
    res2 = roll_damage(rng=rng2, profile=damage_profile, hit_outcome=HitOutcome.HIT)
    assert res1 == res2
    assert res1.total > 0


def test_roll_damage_crit_rolls_dice_twice(damage_profile) -> None:
    seed = 123
    rng1 = RNG(seed=seed)
    rng2 = RNG(seed=seed)

    res_hit = roll_damage(rng=rng1, profile=damage_profile, hit_outcome=HitOutcome.HIT)
    res_crit = roll_damage(
        rng=rng2, profile=damage_profile, hit_outcome=HitOutcome.CRIT
    )

    assert res_crit.total > res_hit.total  # Crit should deal more damage than hit
    assert (
        1 + 1 + 3 + 0 <= res_hit.total <= 6 + 6 + 3 + 0
    )  # 2d6 and 1d8 rolled twice, plus flat 3


def test_roll_damage_multiple_components_sum(damage_profile) -> None:
    seed = 99
    rng1 = RNG(seed=seed)
    rng2 = RNG(seed=seed)

    res1 = roll_damage(rng=rng1, profile=damage_profile, hit_outcome=HitOutcome.HIT)
    res2 = roll_damage(rng=rng2, profile=damage_profile, hit_outcome=HitOutcome.HIT)

    assert res1 == res2
    assert 1 + 1 + 3 + 0 <= res1.total <= 6 + 6 + 3 + 0  # (2d6+3) + (1d8+0)


def test_roll_damage_flat_only_component_adds_flat_bonus_once() -> None:
    # Regression: a component without dice used to crash with AttributeError.
    profile = DamageProfile(
        components=[
            DamageComponent(
                source=SourceRef(kind=SourceKind.ITEM, name='Ring'),
                flat_bonus=3,
            )
        ]
    )
    rng = RNG(seed=1)

    assert roll_damage(rng, profile=profile, hit_outcome=HitOutcome.HIT).total == 3
    assert roll_damage(rng, profile=profile, hit_outcome=HitOutcome.CRIT).total == 3
