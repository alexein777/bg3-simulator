import re
from dataclasses import dataclass
from typing import ClassVar, Protocol, Sequence

from bg3sim.domain.exceptions import InvalidInputError
from bg3sim.domain.sources import SourceRef
from bg3sim.engine.rng import RNG


@dataclass(frozen=True, slots=True)
class Die:
    """
    A die with a specified number of sides.
    Only DND standard dice are supported (d2, d4, d6, d8, d10, d12, d20).
    """

    sides: int

    ALLOWED_SIDES: ClassVar[list[int]] = {2, 4, 6, 8, 10, 12, 20}

    def __post_init__(self) -> None:
        if self.sides not in self.ALLOWED_SIDES:
            raise InvalidInputError(f'Unsupported die: d{self.sides}')

    @property
    def label(self) -> str:
        return f'd{self.sides}'

    def roll(self, rng: RNG) -> int:
        return rng.randint(1, self.sides)


@dataclass(frozen=True, slots=True)
class DicePool:
    """
    A pool of dice to be rolled together.
    For example, 2d6 means rolling 2 six-sided dice and summing the results.
    """

    die: Die
    count: int

    _count_cap: ClassVar[int] = 1000
    _label_pattern: ClassVar[str] = re.compile(r'(?P<count>\d+)d(?P<sides>\d+)')

    @property
    def cap_count(self) -> int:
        """
        The maximum count of dice allowed in a pool to prevent abuse.
        """
        return self._count_cap

    @property
    def label(self) -> str:
        return f'{self.count}d{self.die.sides}'

    def __post_init__(self) -> None:
        if self.count < 1:
            raise InvalidInputError('Count must be at least 1')

        if self.count > self._count_cap:
            raise InvalidInputError(
                f'Count must be at most {self._count_cap} dice to prevent abuse'
            )

    def roll(self, rng: RNG) -> 'PoolRoll':
        rolls = tuple([self.die.roll(rng) for _ in range(self.count)])
        return PoolRoll(pool=self, rolls=rolls)

    @property
    def expected_value(self) -> float:
        """
        The expected value of rolling the dice pool.
        Formula: count * (sides + 1) / 2
        """
        return self.count * (self.die.sides + 1) / 2

    @classmethod
    def from_label(cls, label: str) -> 'DicePool':
        """
        Create a DicePool from a label like '2d6'.
        """
        normalized_label = label.strip().lower()
        match = cls._label_pattern.fullmatch(normalized_label)
        if not match:
            raise InvalidInputError(f'Invalid dice pool label: {label}')

        count = int(match.group('count'))
        sides = int(match.group('sides'))
        die = Die(sides)
        return cls(die=die, count=count)


@dataclass(frozen=True, slots=True)
class PoolRoll:
    """
    The result of rolling a DicePool, including individual rolls and total.

    ``rolls`` is stored internally as a ``tuple`` for immutability and fast
    membership/iteration.  Callers may pass any sequence or iterable of ints;
    it will be coerced automatically.
    """

    pool: DicePool
    rolls: tuple[int]  # callers may supply any sequence; converted in __post_init__

    @property
    def total(self) -> int:
        return sum(self.rolls)

    def __post_init__(self) -> None:
        # normalize input to a tuple so downstream code can rely on immutability
        if not isinstance(self.rolls, tuple):
            object.__setattr__(self, 'rolls', tuple(self.rolls))

        if len(self.rolls) != self.pool.count:
            raise InvalidInputError(
                f'Number of rolls ({len(self.rolls)}) does not match pool count '
                f'({self.pool.count})'
            )

        if self.total != sum(self.rolls):
            raise InvalidInputError(
                f'Total ({self.total}) does not match sum of rolls ({sum(self.rolls)})'
            )

        sides = self.pool.die.sides
        if any(r < 1 or r > sides for r in self.rolls):
            raise InvalidInputError('roll out of bounds for die sides')


class PoolRollModifier(Protocol):
    """
    Protocol for objects that can modify a PoolRoll, such as buffs or debuffs.
    """

    def apply(self, rng: RNG, roll: PoolRoll) -> PoolRoll:
        """
        Apply the modifier to the given PoolRoll, returning a new modified PoolRoll.
        """
        ...


@dataclass(frozen=True, slots=True)
class AppliedPoolModifier:
    source: SourceRef
    modifier: PoolRollModifier
