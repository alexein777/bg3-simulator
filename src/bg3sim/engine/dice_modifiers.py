from dataclasses import dataclass
from typing import ClassVar, Iterable

from bg3sim.domain.dice import PoolRoll, PoolRollModifier
from bg3sim.engine.rng import RNG


@dataclass(frozen=True, slots=True)
class RerollOnceIfIn(PoolRollModifier):
    """
    Reroll any die that shows a value in the specified set, but only once per die.
    For example, to reroll all 1s on a pool of d6, you would use
    RerollOnceIfIn(values={1}).
    """

    values: frozenset[int]

    _min_value: ClassVar[int] = 1
    _max_value: ClassVar[int] = 20

    def __post_init__(self) -> None:
        # be permissive in what we accept
        if not isinstance(self.values, frozenset):
            if isinstance(self.values, Iterable):
                object.__setattr__(self, 'values', frozenset(self.values))
            else:
                raise TypeError('values must be an iterable of ints')

        if not self.values:
            raise ValueError('values set cannot be empty')

        for v in self.values:
            if not (self._min_value <= v <= self._max_value):
                raise ValueError(f'Invalid die value in values set: {v}…')

    def apply(self, rng: RNG, roll: PoolRoll) -> PoolRoll:
        modified_rolls = []
        for die_roll in roll.rolls:
            if die_roll in self.values:
                modified_roll = roll.pool.die.roll(rng)
                modified_rolls.append(modified_roll)
            else:
                modified_rolls.append(die_roll)

        modified_rolls = tuple(modified_rolls)
        return PoolRoll(pool=roll.pool, rolls=modified_rolls)


@dataclass(frozen=True, slots=True)
class RollEachDieTwiceKeepHigher(PoolRollModifier):
    """
    For each die in the pool, roll it twice and keep the higher result.
    This is a common effect for critical hits in many RPG systems.
    """

    def apply(self, rng: RNG, roll: PoolRoll) -> PoolRoll:
        modified_rolls = []
        for die_roll in roll.rolls:
            first_roll = die_roll
            second_roll = roll.pool.die.roll(rng)
            higher_roll = max(first_roll, second_roll)
            modified_rolls.append(higher_roll)

        modified_rolls = tuple(modified_rolls)
        return PoolRoll(pool=roll.pool, rolls=modified_rolls)
