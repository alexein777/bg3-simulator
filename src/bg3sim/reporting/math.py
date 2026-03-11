from typing import Sequence


def running_mean(values: Sequence[int]) -> list[float]:
    """Running mean (cumulative average) of *values*."""
    out: list[float] = []
    total = 0
    for i, v in enumerate(values, start=1):
        total += v
        out.append(total / i)

    return out


def ecdf(values: Sequence[int]) -> tuple[list[int], list[float]]:
    """
    Empirical CDF.

    Returns:
      x: sorted values
      y: cumulative probabilities in (0, 1], i.e. y[i] = (i+1)/n
    """
    if not values:
        return [], []

    x = sorted(values)
    n = len(x)
    y = [(i + 1) / n for i in range(n)]
    return x, y
