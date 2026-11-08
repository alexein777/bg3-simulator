from fractions import Fraction

import pytest

from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.dice import DicePool, PoolRoll
from bg3sim.domain.random_source import RandomSource
from bg3sim.domain.types import RollMode
from bg3sim.engine.rng import RNG
from bg3sim.engine.rolls import roll_d20_test, roll_pool, roll_pool_total
from tests.support import ScriptedRandom, exact_distribution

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
        # A natural 1 is rerolled once and the reroll is kept, even if it is 1.
        (RollMode.NORMAL, [1, 12], 12),
        (RollMode.NORMAL, [1, 1], 1),
        # Each die of an advantage/disadvantage roll is rerolled independently.
        (RollMode.ADVANTAGE, [1, 9, 4], 9),
        (RollMode.ADVANTAGE, [15, 1, 3], 15),
        (RollMode.ADVANTAGE, [1, 1, 1, 6], 6),  # both dice show 1: both rerolled
        (RollMode.DISADVANTAGE, [1, 9, 4], 4),
        (RollMode.DISADVANTAGE, [15, 1, 9], 9),  # the second die's 1 is rerolled too
        (RollMode.DISADVANTAGE, [1, 1, 1, 1], 1),
    ],
)
def test_halfling_luck_rerolls_each_natural_one_once(
    mode: RollMode, dice: list[int], expected: int
) -> None:
    rng = ScriptedRandom(dice)

    assert roll_d20_test(rng, D20TestSpec(mode=mode, halfling_luck=True)) == expected
    assert rng.remaining == 0


@pytest.mark.parametrize(
    ('spec', 'dice'),
    [(NORMAL, [1]), (ADVANTAGE, [1, 1]), (DISADVANTAGE, [15, 1])],
)
def test_without_halfling_luck_a_natural_one_stands(
    spec: D20TestSpec, dice: list[int]
) -> None:
    rng = ScriptedRandom(dice)

    assert roll_d20_test(rng, spec) == 1
    assert rng.remaining == 0


def test_exact_distribution_of_plain_rolls() -> None:
    normal = exact_distribution(lambda rng: roll_d20_test(rng, NORMAL))
    disadvantage = exact_distribution(lambda rng: roll_d20_test(rng, DISADVANTAGE))

    assert normal == {face: Fraction(1, 20) for face in range(1, 21)}
    assert sum(p for face, p in disadvantage.items() if face >= 3) == Fraction(81, 100)


# bg3.wiki "Halfling Luck" table: chance (%) that the natural roll is >= target.
@pytest.mark.parametrize(
    ('mode', 'target', 'wiki_percent'),
    [
        (RollMode.NORMAL, 2, 99.75),
        (RollMode.NORMAL, 10, 57.75),
        (RollMode.NORMAL, 20, 5.25),
        (RollMode.ADVANTAGE, 2, 99.9994),
        (RollMode.ADVANTAGE, 3, 99.7),
        (RollMode.ADVANTAGE, 10, 82.15),
        (RollMode.ADVANTAGE, 20, 10.22),
        (RollMode.DISADVANTAGE, 2, 99.5),
        (RollMode.DISADVANTAGE, 3, 89.3),
        (RollMode.DISADVANTAGE, 10, 33.35),
        (RollMode.DISADVANTAGE, 20, 0.28),
    ],
)
def test_halfling_luck_success_chances_match_the_bg3_wiki_table(
    mode: RollMode, target: int, wiki_percent: float
) -> None:
    spec = D20TestSpec(mode=mode, halfling_luck=True)
    distribution = exact_distribution(lambda rng: roll_d20_test(rng, spec))

    success = sum(p for natural, p in distribution.items() if natural >= target)

    assert sum(distribution.values()) == 1
    # The wiki rounds to at most two decimals.
    assert float(success) * 100 == pytest.approx(wiki_percent, abs=0.005)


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


@pytest.mark.parametrize('modifiers', [[], [_AddToEachDie(1), _DoubleEachDie()]])
def test_roll_pool_total_is_the_roll_pool_total_from_the_same_draws(
    modifiers: list[_AddToEachDie | _DoubleEachDie],
) -> None:
    pool = DicePool.from_label('3d20')
    rng = ScriptedRandom([4, 7, 2])

    total = roll_pool_total(rng, pool, modifiers)

    assert rng.remaining == 0
    assert total == roll_pool(ScriptedRandom([4, 7, 2]), pool, modifiers).total
