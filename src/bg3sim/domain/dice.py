from dataclasses import dataclass
from typing import ClassVar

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
            raise ValueError(f'Unsupported die: d{self.sides}')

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

    def __post_init__(self) -> None:
        if self.count < 1:
            raise ValueError('Count must be at least 1')

    def roll(self, rng: RNG) -> list[int]:
        return [self.die.roll(rng) for _ in range(self.count)]
    
    def total(self, rng: RNG) -> int:
        return sum(self.roll(rng))

    def roll_with_total(self, rng: RNG) -> tuple[list[int], int]:
        rolls = self.roll(rng)
        total = sum(rolls)
        return rolls, total
    
    @property
    def expected_value(self) -> float:
        """
        The expected value of rolling the dice pool.
        Formula: count * (sides + 1) / 2
        """
        return self.count * (self.die.sides + 1) / 2