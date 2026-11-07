from typing import Protocol


class RandomSource(Protocol):
    """
    Source of uniformly distributed integers that every dice roll draws from.

    ``bg3sim.engine.rng.RNG`` is the seeded implementation used by simulations;
    tests can supply scripted sources to force exact roll sequences.
    """

    def randint(self, a: int, b: int) -> int:
        """Return an integer N such that ``a <= N <= b``."""
        ...
