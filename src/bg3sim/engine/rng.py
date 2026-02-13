
import random
from dataclasses import dataclass


@dataclass(slots=True)
class RNG:
    """
    Deterministic RNG wrapper for reproducible simulations.
    """

    seed: int | None = None

    def __post_init__(self) -> None:
        self._random = random.Random(self.seed)

    def randint(self, a: int, b: int) -> int:
        return self._random.randint(a, b)

    def random(self) -> float:
        return self._random.random()