from collections.abc import Collection, Iterable
from dataclasses import dataclass
from typing import ClassVar

from bg3sim.domain.dice import PoolRoll, PoolRollModifier
from bg3sim.domain.random_source import RandomSource
from bg3sim.engine.exceptions import EngineValidationError


@dataclass(frozen=True, slots=True)
class RerollOnceIfIn(PoolRollModifier):
    """
    Reroll each die showing one of ``values`` once and keep the new result
    (e.g. Great Weapon Fighting: ``RerollOnceIfIn(values={1, 2})``).

    ``values`` accepts any collection of ints and is stored as a frozenset.
    """

    values: Collection[int]

    _MIN_VALUE: ClassVar[int] = 1
    _MAX_VALUE: ClassVar[int] = 20

    def __post_init__(self) -> None:
        if not isinstance(self.values, Iterable):
            raise EngineValidationError('values must be an iterable of ints')

        object.__setattr__(self, 'values', frozenset(self.values))

        if not self.values:
            raise EngineValidationError('values set cannot be empty')

        for v in self.values:
            if not (self._MIN_VALUE <= v <= self._MAX_VALUE):
                raise EngineValidationError(f'Invalid die value in values set: {v}')

    def apply(self, rng: RandomSource, roll: PoolRoll) -> PoolRoll:
        return PoolRoll(
            pool=roll.pool,
            rolls=tuple(
                roll.pool.die.roll(rng) if face in self.values else face
                for face in roll.rolls
            ),
        )


@dataclass(frozen=True, slots=True)
class RollEachDieTwiceKeepHigher(PoolRollModifier):
    """
    Roll each die once more and keep the higher result
    (e.g. Savage Attacker in BG3, applied per die).
    """

    def apply(self, rng: RandomSource, roll: PoolRoll) -> PoolRoll:
        return PoolRoll(
            pool=roll.pool,
            rolls=tuple(max(face, roll.pool.die.roll(rng)) for face in roll.rolls),
        )
