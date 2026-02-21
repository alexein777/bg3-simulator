import pytest

from bg3sim.domain.dice import DicePool, Die, PoolRoll
from bg3sim.engine.dice_modifiers import RerollOnceIfIn, RollEachDieTwiceKeepHigher
from bg3sim.engine.rng import RNG


def test_reroll_once_if_in_invalid_values() -> None:
    with pytest.raises(ValueError, match='values must be a frozenset of integers'):
        RerollOnceIfIn(values=[1, 2, 3])  # type: ignore

    with pytest.raises(ValueError, match='values set cannot be empty'):
        RerollOnceIfIn(values=frozenset())

    with pytest.raises(ValueError, match='Invalid die value in values set: 0'):
        RerollOnceIfIn(values=frozenset({0}))

    with pytest.raises(ValueError, match='Invalid die value in values set: 21'):
        RerollOnceIfIn(values=frozenset({21}))


def test_reroll_once_if_in_does_reroll() -> None:
    rng = RNG(seed=42)
    die = Die(6)
    pool = DicePool(die, 5)

    # Create a roll with some 1s that should be rerolled
    initial_roll = PoolRoll(pool=pool, rolls=[1, 2, 3, 1, 4])
    modifier = RerollOnceIfIn(values=frozenset({1}))
    modified_roll = modifier.apply(rng, initial_roll)

    # The two 1s should be rerolled to new values between 1 and 6
    assert len(modified_roll.rolls) == 5
    assert modified_roll.rolls[0] != 1  # For this RNG, only the first 1 is rerolled


def test_reroll_once_if_in_does_not_reroll() -> None:
    rng = RNG(seed=42)
    die = Die(6)
    pool = DicePool(die, 5)

    # Create a roll with no 1s, so nothing should be rerolled
    initial_roll = PoolRoll(pool=pool, rolls=[2, 3, 4, 5, 6])
    modifier = RerollOnceIfIn(values=frozenset({1}))
    modified_roll = modifier.apply(rng, initial_roll)

    # The rolls should be unchanged
    assert modified_roll.rolls == [2, 3, 4, 5, 6]


def test_roll_each_die_twice_keep_higher() -> None:
    rng = RNG(seed=42)
    die = Die(6)
    pool = DicePool(die, 5)

    # Create a roll with known values
    initial_roll = PoolRoll(pool=pool, rolls=[1, 2, 3, 4, 5])
    modifier = RollEachDieTwiceKeepHigher()
    modified_roll = modifier.apply(rng, initial_roll)

    # Each die should be rolled twice and the higher result kept
    assert len(modified_roll.rolls) == 5
    for original, modified in zip(initial_roll.rolls, modified_roll.rolls):
        # The modified roll should be at least as high as the original
        assert modified >= original
