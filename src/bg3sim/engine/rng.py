
import random
from dataclasses import dataclass, field


@dataclass(slots=True)
class RNG:
    """
    Deterministic RNG wrapper for reproducible simulations.
    """

    seed: int | None = None

    _random: random.Random = field(init=False, repr=False, compare=False)


    def __post_init__(self) -> None:
        self._random = random.Random(self.seed)

    def randint(self, a: int, b: int) -> int:
        return self._random.randint(a, b)

    def random(self) -> float:
        return self._random.random()