from bg3sim.domain.types import HitOutcome
from bg3sim.engine.attack import resolve_attack
from tests.support import ScriptedRandom, attack_profile

# d20 + 5 to hit; 1d6 + 2 damage.
SHORTSWORD = attack_profile(bonus=5, pool='1d6', flat=2)


def test_miss_rolls_no_damage_dice() -> None:
    rng = ScriptedRandom([3])

    res = resolve_attack(rng, profile=SHORTSWORD, target_ac=15)

    assert res.hit_outcome == HitOutcome.MISS
    assert res.total_damage == 0
    assert rng.remaining == 0


def test_hit_rolls_damage_once() -> None:
    rng = ScriptedRandom([12, 4])

    res = resolve_attack(rng, profile=SHORTSWORD, target_ac=15)

    assert res.hit_outcome == HitOutcome.HIT
    assert res.attack_roll_result.total == 17
    assert res.total_damage == 4 + 2
    assert rng.remaining == 0


def test_crit_rolls_damage_dice_twice() -> None:
    rng = ScriptedRandom([20, 4, 6])

    res = resolve_attack(rng, profile=SHORTSWORD, target_ac=30)

    assert res.hit_outcome == HitOutcome.CRIT
    assert res.total_damage == 4 + 6 + 2
    assert rng.remaining == 0
