from dataclasses import dataclass

from bg3sim.engine.rng import RNG


_ALLOWED_SIDES: set[int] = {2, 4, 6, 8, 10, 12, 20}


@dataclass(frozen=True, slots=True)
class Die:
    sides: int

    def __post_init__(self) -> None:
        if self.sides not in _ALLOWED_SIDES:
            raise ValueError(f'Unsupported die: d{self.sides}')

    @property
    def label(self) -> str:
        return f'd{self.sides}'

    def roll(self, rng: RNG) -> int:
        return rng.randint(1, self.sides)
