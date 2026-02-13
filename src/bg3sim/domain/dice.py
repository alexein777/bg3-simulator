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