from typing import Sequence

from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.dice import DicePool, Die, PoolRoll, PoolRollModifier
from bg3sim.domain.types import RollMode
from bg3sim.engine.rng import RNG

_D20 = Die(20)


def roll_d20_test(rng: RNG, spec: D20TestSpec) -> int:
    """
    Roll a d20 test applying advantage/disadvantage and optional Halfling Luck.
    Halfling Luck: if a die shows natural 1, reroll it once (must accept new roll).
    Returns the final face value (1..20).
    """
    num = 2 if spec.mode in (RollMode.ADVANTAGE, RollMode.DISADVANTAGE) else 1
    rolls: list[int] = []

    for _ in range(num):
        r = _D20.roll(rng)

        if spec.halfling_luck and r == 1:
            r = _D20.roll(rng)

        rolls.append(r)

    if spec.mode == RollMode.ADVANTAGE:
        return max(rolls)
    if spec.mode == RollMode.DISADVANTAGE:
        return min(rolls)

    return rolls[0]


def roll_pool(
    rng: RNG,
    pool: DicePool,
    modifiers: Sequence[PoolRollModifier] = (),
) -> PoolRoll:
    """
    Roll a dice pool and apply any modifiers in order.
    """
    roll = pool.roll(rng)
    for modifier in modifiers:
        roll = modifier.apply(rng, roll)

    return roll
