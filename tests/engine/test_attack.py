from bg3sim.domain.types import HitOutcome
from bg3sim.engine.attack import resolve_attack
from tests.support import (
    SNEAK_ATTACK_SOURCE,
    ScriptedRandom,
    attack_profile,
    sneak_attack,
)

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


SNEAKY_SHORTSWORD = attack_profile(
    bonus=5, pool='1d6', flat=2, once_per_turn_damage=[sneak_attack()]
)


def test_hit_adds_unspent_once_per_turn_damage() -> None:
    rng = ScriptedRandom([12, 4, 3, 5])  # d20, 1d6 weapon, 2d6 Sneak Attack

    res = resolve_attack(rng, profile=SNEAKY_SHORTSWORD, target_ac=15)

    assert [c.source for c in res.damage_result.contributions][
        -1
    ] == SNEAK_ATTACK_SOURCE
    assert res.total_damage == 4 + 2 + 3 + 5
    assert rng.remaining == 0


def test_spent_once_per_turn_damage_is_not_rolled_again() -> None:
    rng = ScriptedRandom([12, 4])

    res = resolve_attack(
        rng,
        profile=SNEAKY_SHORTSWORD,
        target_ac=15,
        spent_once_per_turn={SNEAK_ATTACK_SOURCE},
    )

    assert res.total_damage == 4 + 2
    assert rng.remaining == 0


def test_miss_adds_no_once_per_turn_damage() -> None:
    rng = ScriptedRandom([3])

    res = resolve_attack(rng, profile=SNEAKY_SHORTSWORD, target_ac=15)

    assert res.total_damage == 0
    assert rng.remaining == 0
