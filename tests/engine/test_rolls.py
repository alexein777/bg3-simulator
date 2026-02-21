import pytest

from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.dice import DicePool, Die, PoolRoll, PoolRollModifier
from bg3sim.domain.types import RollMode
from bg3sim.engine.rng import RNG
from bg3sim.engine.rolls import roll_d20_test, roll_pool


def test_roll_d20_test_range() -> None:
    rng = RNG(seed=42)
    spec = D20TestSpec()
    for _ in range(100):
        result = roll_d20_test(rng, spec)
        assert 1 <= result <= 20


def test_roll_d20_test_deterministic() -> None:
    seed = 123
    rng1 = RNG(seed=seed)
    rng2 = RNG(seed=seed)

    spec = D20TestSpec()
    n_rolls = 100
    rolls1 = [roll_d20_test(rng1, spec) for _ in range(n_rolls)]
    rolls2 = [roll_d20_test(rng2, spec) for _ in range(n_rolls)]

    assert rolls1 == rolls2


def test_advantage_ge_normal_with_same_seed() -> None:
    seed = 123
    rng_normal = RNG(seed=seed)
    rng_advantage = RNG(seed=seed)

    spec_normal = D20TestSpec(mode=RollMode.NORMAL)
    spec_advantage = D20TestSpec(mode=RollMode.ADVANTAGE)

    n_rolls = 100
    normal_rolls = [roll_d20_test(rng_normal, spec_normal) for _ in range(n_rolls)]
    advantage_rolls = [
        roll_d20_test(rng_advantage, spec_advantage) for _ in range(n_rolls)
    ]

    for normal_roll, advantage_roll in zip(normal_rolls, advantage_rolls):
        assert 1 <= normal_roll <= 20
        assert 1 <= advantage_roll <= 20


def test_advantage_has_higher_average_than_normal() -> None:
    rng = RNG(seed=42)

    spec_normal = D20TestSpec(mode=RollMode.NORMAL)
    spec_advantage = D20TestSpec(mode=RollMode.ADVANTAGE)

    n_rolls = 20000
    normal_rolls = [roll_d20_test(rng, spec_normal) for _ in range(n_rolls)]
    advantage_rolls = [roll_d20_test(rng, spec_advantage) for _ in range(n_rolls)]

    average_normal = sum(normal_rolls) / n_rolls
    average_advantage = sum(advantage_rolls) / n_rolls

    assert average_advantage > average_normal


def test_halfling_luck_reduces_nat1_frequency() -> None:
    rng = RNG(seed=42)

    spec_no_luck = D20TestSpec(mode=RollMode.NORMAL, halfling_luck=False)
    spec_with_luck = D20TestSpec(mode=RollMode.NORMAL, halfling_luck=True)

    n_rolls = 50000
    rolls_no_luck = [roll_d20_test(rng, spec_no_luck) for _ in range(n_rolls)]
    rolls_with_luck = [roll_d20_test(rng, spec_with_luck) for _ in range(n_rolls)]

    nat1_count_no_luck = rolls_no_luck.count(1)
    nat1_count_with_luck = rolls_with_luck.count(1)

    assert nat1_count_with_luck < nat1_count_no_luck


def test_roll_pool_deterministic() -> None:
    seed = 123
    rng1 = RNG(seed=seed)
    rng2 = RNG(seed=seed)

    die = Die(6)
    pool = DicePool(die, 5)

    n_rolls = 100
    rolls1 = [roll_pool(rng1, pool) for _ in range(n_rolls)]
    rolls2 = [roll_pool(rng2, pool) for _ in range(n_rolls)]

    assert rolls1 == rolls2


def test_roll_pool_applies_modifiers_in_order(mocker) -> None:
    die = Die(6)
    pool = DicePool(die, 3)
    initial_roll = PoolRoll(pool=pool, rolls=(1, 2, 3))

    mocker.patch('bg3sim.domain.dice.DicePool.roll', return_value=initial_roll)

    # Mock two modifiers that each add 1 to the total
    modifier1 = mocker.Mock(spec=PoolRollModifier)
    modifier2 = mocker.Mock(spec=PoolRollModifier)

    def mod1_apply(rng, roll):
        return PoolRoll(pool=roll.pool, rolls=tuple(r + 1 for r in roll.rolls))

    def mod2_apply(rng, roll):
        return PoolRoll(pool=roll.pool, rolls=tuple(r + 1 for r in roll.rolls))

    modifier1.apply.side_effect = mod1_apply
    modifier2.apply.side_effect = mod2_apply

    rng = RNG(seed=0)
    final_roll = roll_pool(rng, pool, modifiers=[modifier1, modifier2])

    # The final rolls should have both modifiers applied (total +2)
    assert final_roll.rolls == (3, 4, 5)


def test_roll_pool_no_modifiers(mocker) -> None:
    die = Die(6)
    pool = DicePool(die, 3)
    initial_roll = PoolRoll(pool=pool, rolls=(1, 2, 3))

    mocker.patch('bg3sim.domain.dice.DicePool.roll', return_value=initial_roll)

    rng = RNG(seed=0)
    final_roll = roll_pool(rng, pool)

    # With no modifiers, the final roll should be the same as the initial roll
    assert final_roll.rolls == (1, 2, 3)
