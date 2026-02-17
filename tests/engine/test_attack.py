import pytest

from bg3sim.domain.attacks import AttackProfile
from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.damages import DamageComponent, DamageProfile
from bg3sim.domain.dice import DicePool
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.types import HitOutcome, RollMode
from bg3sim.engine.attack import resolve_attack
from bg3sim.engine.rng import RNG


@pytest.fixture
def attack_profile():
    """Reusable AttackProfile instance for tests."""
    damage_component = DamageComponent(
        pool=DicePool.from_label('1d6'),
        source=SourceRef(kind=SourceKind.WEAPON, name='Shortsword'),
        flat_bonus=2,
        damage_type='slashing',
    )
    damage_profile = DamageProfile(components=[damage_component])

    return AttackProfile(
        name='test_attack',
        attack_bonus=7,
        damage=damage_profile,
        spec=D20TestSpec(mode=RollMode.NORMAL, halfling_luck=False),
        crit_min=20,
    )


def test_resolve_attack_miss_deals_zero_damage(mocker, attack_profile) -> None:
    mocker.patch(
        'bg3sim.engine.attack.resolve_attack_roll', return_value=HitOutcome.MISS
    )

    rng = RNG(seed=123)
    res = resolve_attack(rng, profile=attack_profile, target_ac=1)

    assert res.hit_outcome == HitOutcome.MISS
    assert res.damage_result.total == 0


def test_resolve_attack_hit_deals_damage(mocker, attack_profile) -> None:
    mocker.patch(
        'bg3sim.engine.attack.resolve_attack_roll', return_value=HitOutcome.HIT
    )

    rng = RNG(seed=123)
    res = resolve_attack(rng, profile=attack_profile, target_ac=100)
    assert res.hit_outcome == HitOutcome.HIT
    assert res.damage_result.total >= 3  # Minimum damage is 1 (die) +


def test_resolve_attack_crit_deals_damage_more_than_hit(mocker, attack_profile) -> None:
    seed = 123
    rng_hit = RNG(seed=seed)
    rng_crit = RNG(seed=seed)

    mocker.patch(
        'bg3sim.engine.attack.resolve_attack_roll', return_value=HitOutcome.HIT
    )
    hit_result = resolve_attack(rng_hit, profile=attack_profile, target_ac=100)

    mocker.patch(
        'bg3sim.engine.attack.resolve_attack_roll', return_value=HitOutcome.CRIT
    )
    crit_result = resolve_attack(rng_crit, profile=attack_profile, target_ac=100)

    assert hit_result.hit_outcome == HitOutcome.HIT
    assert crit_result.hit_outcome == HitOutcome.CRIT
    assert crit_result.damage_result.total > hit_result.damage_result.total
