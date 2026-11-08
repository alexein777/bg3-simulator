import random
from dataclasses import dataclass, field


@dataclass(slots=True)
class RNG:
    """
    Seeded random source for reproducible simulations (a ``RandomSource``).

    The same seed and the same sequence of draws always yield the same values.
    """

    seed: int | None = None

    _random: random.Random = field(init=False, repr=False, compare=False)

    def __post_init__(self) -> None:
        self._random = random.Random(self.seed)

    def randint(self, a: int, b: int) -> int:
        # random.Random.randint(a, b) is randrange(a, b + 1): same draws, one
        # call fewer on the engine's hottest path.
        return self._random.randrange(a, b + 1)
