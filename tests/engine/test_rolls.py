import pytest

from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.dice import DicePool, PoolRoll
from bg3sim.domain.random_source import RandomSource
from bg3sim.domain.types import RollMode
from bg3sim.engine.rng import RNG
from bg3sim.engine.rolls import roll_d20_test, roll_pool
from tests.support import ScriptedRandom

NORMAL = D20TestSpec(mode=RollMode.NORMAL)
ADVANTAGE = D20TestSpec(mode=RollMode.ADVANTAGE)
DISADVANTAGE = D20TestSpec(mode=RollMode.DISADVANTAGE)


@pytest.mark.parametrize(
    ('spec', 'dice', 'expected'),
    [
        (NORMAL, [7], 7),
        (ADVANTAGE, [7, 15], 15),
        (ADVANTAGE, [15, 7], 15),
        (DISADVANTAGE, [7, 15], 7),
        (DISADVANTAGE, [15, 7], 7),
    ],
)
def test_roll_d20_test_keeps_higher_or_lower_die(
    spec: D20TestSpec, dice: list[int], expected: int
) -> None:
    rng = ScriptedRandom(dice)

    assert roll_d20_test(rng, spec) == expected
    assert rng.remaining == 0


@pytest.mark.parametrize(
    ('mode', 'dice', 'expected'),
    [
        # A natural 1 on the first die is rerolled once; the reroll is kept even if 1.
        (RollMode.NORMAL, [1, 12], 12),
        (RollMode.NORMAL, [1, 1], 1),
        (RollMode.ADVANTAGE, [1, 9, 4], 9),
        (RollMode.DISADVANTAGE, [1, 9, 4], 4),
        # Current project rule: the second die is never rerolled (decision D3).
        (RollMode.DISADVANTAGE, [15, 1], 1),
        (RollMode.ADVANTAGE, [1, 1, 1], 1),
    ],
)
def test_halfling_luck_rerolls_only_a_natural_one_on_the_first_die(
    mode: RollMode, dice: list[int], expected: int
) -> None:
    rng = ScriptedRandom(dice)

    assert roll_d20_test(rng, D20TestSpec(mode=mode, halfling_luck=True)) == expected
    assert rng.remaining == 0


def test_without_halfling_luck_a_natural_one_stands() -> None:
    assert roll_d20_test(ScriptedRandom([1]), NORMAL) == 1


def test_roll_d20_test_seeded_rolls_are_reproducible_and_in_range() -> None:
    rolls1 = [roll_d20_test(RNG(seed=7), ADVANTAGE) for _ in range(50)]
    rolls2 = [roll_d20_test(RNG(seed=7), ADVANTAGE) for _ in range(50)]

    assert rolls1 == rolls2
    assert all(1 <= r <= 20 for r in rolls1)


def test_advantage_has_higher_average_than_normal() -> None:
    rng = RNG(seed=42)
    n = 20_000
    normal = sum(roll_d20_test(rng, NORMAL) for _ in range(n)) / n
    advantage = sum(roll_d20_test(rng, ADVANTAGE) for _ in range(n)) / n

    assert advantage > normal


class _AddToEachDie:
    """Test modifier: adds ``amount`` to every face without drawing dice."""

    def __init__(self, amount: int) -> None:
        self.amount = amount

    def apply(self, rng: RandomSource, roll: PoolRoll) -> PoolRoll:
        return PoolRoll(pool=roll.pool, rolls=[r + self.amount for r in roll.rolls])


class _DoubleEachDie:
    def apply(self, rng: RandomSource, roll: PoolRoll) -> PoolRoll:
        return PoolRoll(pool=roll.pool, rolls=[r * 2 for r in roll.rolls])


def test_roll_pool_without_modifiers_returns_raw_dice() -> None:
    roll = roll_pool(ScriptedRandom([2, 5, 1]), DicePool.from_label('3d6'))

    assert roll.rolls == (2, 5, 1)


def test_roll_pool_applies_modifiers_in_order() -> None:
    pool = DicePool.from_label('2d20')

    add_then_double = roll_pool(
        ScriptedRandom([1, 3]), pool, modifiers=[_AddToEachDie(1), _DoubleEachDie()]
    )
    double_then_add = roll_pool(
        ScriptedRandom([1, 3]), pool, modifiers=[_DoubleEachDie(), _AddToEachDie(1)]
    )

    assert add_then_double.rolls == (4, 8)
    assert double_then_add.rolls == (3, 7)
