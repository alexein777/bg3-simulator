import pytest

from bg3sim.domain.dice import DicePool, Die, PoolRoll
from bg3sim.engine.dice_modifiers import RerollOnceIfIn, RollEachDieTwiceKeepHigher
from bg3sim.engine.exceptions import EngineValidationError
from bg3sim.engine.rng import RNG


def test_reroll_once_if_in_invalid_values() -> None:
    # any iterable is allowed; it will be converted internally
    modifier = RerollOnceIfIn(values=[1, 2, 3])  # type: ignore
    assert modifier.values == frozenset({1, 2, 3})

    with pytest.raises(EngineValidationError, match='values set cannot be empty'):
        RerollOnceIfIn(values=frozenset())

    with pytest.raises(EngineValidationError, match='Invalid die value in values set: 0'):
        RerollOnceIfIn(values=frozenset({0}))

    with pytest.raises(EngineValidationError, match='Invalid die value in values set: 21'):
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


def test_reroll_once_if_in_rerolls_each_matching_die(mocker) -> None:
    die = Die(6)
    pool = DicePool(die, 5)
    initial = PoolRoll(pool=pool, rolls=(1, 2, 1, 4, 1))

    # Force deterministic rerolls: return 6, 5, 1 (note last is allowed)
    seq = iter([6, 5, 1])
    mocker.patch('bg3sim.domain.dice.Die.roll', lambda x, y: next(seq))

    rng = RNG(seed=0)
    m = RerollOnceIfIn(values=frozenset({1}))
    out = m.apply(rng, initial)

    assert out.rolls == (6, 2, 5, 4, 1)


def test_roll_each_die_twice_keep_higher(mocker) -> None:
    die = Die(6)
    pool = DicePool(die, 5)
    initial = PoolRoll(pool=pool, rolls=(1, 2, 3, 4, 5))

    # Second rolls for each die: [2, 1, 6, 4, 1]
    seq = iter([2, 1, 6, 4, 1])
    mocker.patch('bg3sim.domain.dice.Die.roll', lambda x, y: next(seq))

    rng = RNG(seed=0)
    m = RollEachDieTwiceKeepHigher()
    out = m.apply(rng, initial)

    # max per die: [2, 2, 6, 4, 5]
    assert out.rolls == (2, 2, 6, 4, 5)
