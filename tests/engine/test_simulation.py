import pytest

from bg3sim.domain.attacks import AttackProfile
from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.damages import DamageComponent, DamageProfile
from bg3sim.domain.dice import DicePool
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.types import RollMode
from bg3sim.engine.rng import RNG
from bg3sim.engine.simulation import AttackSimSummary, simulate_attacks


@pytest.fixture
def attack_profile():
    """Reusable AttackProfile instance for tests."""
    damage_component = DamageComponent(
        pool=DicePool.from_label('1d6'),
        source=SourceRef(kind=SourceKind.WEAPON, name='Test Sword'),
        flat_bonus=2,
        damage_type='slashing',
    )
    damage_profile = DamageProfile(components=[damage_component])
    spec = D20TestSpec(mode=RollMode.NORMAL, halfling_luck=False)

    return AttackProfile(
        name='test_attack',
        attack_bonus=5,
        damage=damage_profile,
        spec=spec,
        crit_min=20,
    )


def test_simulate_attacks_invalid_n(attack_profile):
    rng = RNG(seed=123)
    with pytest.raises(
        ValueError, match='Number of attacks must be a positive integer'
    ):
        simulate_attacks(rng, profile=attack_profile, target_ac=10, n=0)

    with pytest.raises(
        ValueError, match='Number of attacks must be a positive integer'
    ):
        simulate_attacks(rng, profile=attack_profile, target_ac=10, n=-5)


def test_simulate_attacks_deterministic(attack_profile) -> None:
    seed = 123
    rng1 = RNG(seed=seed)
    rng2 = RNG(seed=seed)

    summary1 = simulate_attacks(rng1, profile=attack_profile, target_ac=10, n=1000)
    summary2 = simulate_attacks(rng2, profile=attack_profile, target_ac=10, n=1000)
    assert summary1 == summary2
