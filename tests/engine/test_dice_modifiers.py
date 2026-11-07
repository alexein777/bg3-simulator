import pytest

from bg3sim.domain.dice import DicePool, PoolRoll
from bg3sim.engine.dice_modifiers import RerollOnceIfIn, RollEachDieTwiceKeepHigher
from bg3sim.engine.exceptions import EngineValidationError
from tests.support import ScriptedRandom

D6_POOL = DicePool.from_label('5d6')


def test_reroll_once_if_in_accepts_any_collection_and_validates_values() -> None:
    assert RerollOnceIfIn(values=[1, 2, 3]).values == frozenset({1, 2, 3})

    with pytest.raises(EngineValidationError, match='values set cannot be empty'):
        RerollOnceIfIn(values=frozenset())

    with pytest.raises(
        EngineValidationError, match='Invalid die value in values set: 0'
    ):
        RerollOnceIfIn(values={0})

    with pytest.raises(
        EngineValidationError, match='Invalid die value in values set: 21'
    ):
        RerollOnceIfIn(values={21})

    with pytest.raises(
        EngineValidationError, match='values must be an iterable of ints'
    ):
        RerollOnceIfIn(values=3)  # type: ignore[arg-type]


def test_reroll_once_if_in_rerolls_each_matching_die_once_and_keeps_result() -> None:
    initial = PoolRoll(pool=D6_POOL, rolls=(1, 2, 1, 4, 1))
    rng = ScriptedRandom([6, 5, 1])  # the last reroll shows 1 again and is kept

    out = RerollOnceIfIn(values={1}).apply(rng, initial)

    assert out.rolls == (6, 2, 5, 4, 1)
    assert rng.remaining == 0


def test_reroll_once_if_in_without_matches_draws_nothing() -> None:
    initial = PoolRoll(pool=D6_POOL, rolls=(3, 4, 5, 6, 3))

    assert RerollOnceIfIn(values={1, 2}).apply(ScriptedRandom([]), initial) == initial


def test_roll_each_die_twice_keep_higher() -> None:
    initial = PoolRoll(pool=D6_POOL, rolls=(1, 2, 3, 4, 5))
    rng = ScriptedRandom([2, 1, 6, 4, 1])

    out = RollEachDieTwiceKeepHigher().apply(rng, initial)

    assert out.rolls == (2, 2, 6, 4, 5)
    assert rng.remaining == 0
