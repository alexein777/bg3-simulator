from collections.abc import Sequence

from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.dice import DicePool, Die, PoolRoll, PoolRollModifier
from bg3sim.domain.random_source import RandomSource
from bg3sim.domain.types import RollMode

_D20 = Die(20)


def roll_d20_test(rng: RandomSource, spec: D20TestSpec) -> int:
    """
    Roll a d20 test applying advantage/disadvantage and optional Halfling Luck,
    returning the natural face value (1..20).

    Halfling Luck (current project rule, see docs/mechanics.md): if the FIRST
    die shows a natural 1 it is rerolled once and the new value is kept. The
    second die of an advantage/disadvantage roll is never rerolled.
    """
    first_roll = _D20.roll(rng)
    if spec.halfling_luck and first_roll == 1:
        first_roll = _D20.roll(rng)

    if spec.mode == RollMode.ADVANTAGE:
        return max(first_roll, _D20.roll(rng))
    if spec.mode == RollMode.DISADVANTAGE:
        return min(first_roll, _D20.roll(rng))
    return first_roll


def roll_pool(
    rng: RandomSource,
    pool: DicePool,
    modifiers: Sequence[PoolRollModifier] = (),
) -> PoolRoll:
    """Roll a dice pool, then apply each modifier in order."""
    roll = pool.roll(rng)
    for modifier in modifiers:
        roll = modifier.apply(rng, roll)

    return roll
