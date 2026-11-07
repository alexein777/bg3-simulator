from collections.abc import Sequence

from bg3sim.reporting.exceptions import MathValidationError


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


def percentile(values: Sequence[int], p: float) -> float:
    """p‑th percentile of *values*."""
    if not values:
        raise MathValidationError('Cannot compute percentile of empty sequence')

    if not (0 <= p <= 100):
        raise MathValidationError('Percentile must be between 0 and 100')

    sorted_values = sorted(values)
    n = len(sorted_values)
    rank = p / 100 * (n - 1)
    lower_idx = int(rank)
    upper_idx = min(lower_idx + 1, n - 1)
    weight = rank - lower_idx

    return (1 - weight) * sorted_values[lower_idx] + weight * sorted_values[upper_idx]
