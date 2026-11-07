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

    Halfling Luck (BG3 patch 6+, see docs/mechanics.md): every d20 that shows a
    natural 1 is rerolled once and the new value is kept, even if it is 1 again.
    With advantage or disadvantage each die is rerolled independently, so two
    1s means both dice are rerolled.
    """
    first_roll = _roll_d20(rng, spec.halfling_luck)
    if spec.mode == RollMode.ADVANTAGE:
        return max(first_roll, _roll_d20(rng, spec.halfling_luck))
    if spec.mode == RollMode.DISADVANTAGE:
        return min(first_roll, _roll_d20(rng, spec.halfling_luck))
    return first_roll


def _roll_d20(rng: RandomSource, halfling_luck: bool) -> int:
    roll = _D20.roll(rng)
    if halfling_luck and roll == 1:
        return _D20.roll(rng)
    return roll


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
