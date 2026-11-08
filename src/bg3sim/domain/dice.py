import re
from collections.abc import Sequence
from dataclasses import dataclass
from typing import ClassVar, Protocol

from bg3sim.domain.exceptions import InvalidInputError
from bg3sim.domain.random_source import RandomSource
from bg3sim.domain.sources import SourceRef


@dataclass(frozen=True, slots=True)
class Die:
    """
    A die with a specified number of sides.
    Only DND standard dice are supported (d2, d4, d6, d8, d10, d12, d20).
    """

    sides: int

    ALLOWED_SIDES: ClassVar[tuple[int, ...]] = (2, 4, 6, 8, 10, 12, 20)

    def __post_init__(self) -> None:
        if self.sides not in self.ALLOWED_SIDES:
            raise InvalidInputError(f'Unsupported die: d{self.sides}')

    @property
    def label(self) -> str:
        return f'd{self.sides}'

    def roll(self, rng: RandomSource) -> int:
        return rng.randint(1, self.sides)


@dataclass(frozen=True, slots=True)
class DicePool:
    """
    A pool of identical dice rolled together and summed, e.g. 2d6.
    """

    die: Die
    count: int

    MAX_COUNT: ClassVar[int] = 1000
    _LABEL_PATTERN: ClassVar[re.Pattern[str]] = re.compile(
        r'(?P<count>\d+)d(?P<sides>\d+)'
    )

    def __post_init__(self) -> None:
        if self.count < 1:
            raise InvalidInputError('Count must be at least 1')

        if self.count > self.MAX_COUNT:
            raise InvalidInputError(
                f'Count must be at most {self.MAX_COUNT} dice to prevent abuse'
            )

    @property
    def label(self) -> str:
        return f'{self.count}{self.die.label}'

    @property
    def expected_value(self) -> float:
        """Expected total of one roll: count * (sides + 1) / 2."""
        return self.count * (self.die.sides + 1) / 2

    def roll(self, rng: RandomSource) -> 'PoolRoll':
        # Each die is Die.roll, inlined: this is the engine's hottest loop.
        randint, sides = rng.randint, self.die.sides
        return PoolRoll(
            pool=self, rolls=tuple([randint(1, sides) for _ in range(self.count)])
        )

    @classmethod
    def from_label(cls, label: str) -> 'DicePool':
        """Create a DicePool from a label like '2d6' (case and padding ignored)."""
        match = cls._LABEL_PATTERN.fullmatch(label.strip().lower())
        if not match:
            raise InvalidInputError(f'Invalid dice pool label: {label}')

        return cls(die=Die(int(match.group('sides'))), count=int(match.group('count')))


@dataclass(frozen=True, slots=True)
class PoolRoll:
    """
    The face values produced by rolling a DicePool.

    ``rolls`` accepts any sequence of ints and is stored as a tuple.
    """

    pool: DicePool
    rolls: Sequence[int]

    def __post_init__(self) -> None:
        object.__setattr__(self, 'rolls', tuple(self.rolls))

        if len(self.rolls) != self.pool.count:
            raise InvalidInputError(
                f'Number of rolls ({len(self.rolls)}) does not match pool count '
                f'({self.pool.count})'
            )

        # Non-empty: the count check above and DicePool.count >= 1.
        if min(self.rolls) < 1 or max(self.rolls) > self.pool.die.sides:
            raise InvalidInputError('roll out of bounds for die sides')

    @property
    def total(self) -> int:
        return sum(self.rolls)


class PoolRollModifier(Protocol):
    """
    A rule that transforms a PoolRoll, e.g. Great Weapon Fighting rerolls.
    """

    def apply(self, rng: RandomSource, roll: PoolRoll) -> PoolRoll:
        """Return a new PoolRoll with the modifier applied."""
        ...


@dataclass(frozen=True, slots=True)
class AppliedPoolModifier:
    """A PoolRollModifier together with the source that grants it."""

    source: SourceRef
    modifier: PoolRollModifier
