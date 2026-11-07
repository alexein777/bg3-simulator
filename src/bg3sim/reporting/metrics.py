"""Summary statistics of a simulation run: per-turn damage and per-attack rates."""

from collections.abc import Callable, Sequence
from dataclasses import dataclass
from statistics import mean, median, stdev

from bg3sim.domain.attacks import AttackResult
from bg3sim.domain.types import HitOutcome
from bg3sim.engine.simulation import TurnsSimResult
from bg3sim.reporting.exceptions import ReportingValidationError
from bg3sim.reporting.math import percentile


@dataclass(frozen=True, slots=True)
class TurnSimulationMetrics:
    """
    Summary statistics of one simulation run. Build with :meth:`from_result`.

    Damage statistics are per turn (DPR); rates are per attack, except
    ``zero_damage_rate``, which is the fraction of turns that dealt no damage.
    """

    total_damage: int
    max_damage: int
    mean_damage: float
    stddev_damage: float
    median_damage: float
    p90_damage: float
    p95_damage: float
    zero_damage_rate: float
    hit_rate: float
    crit_rate: float
    miss_rate: float
    nat1_rate: float

    @classmethod
    def from_result(cls, result: TurnsSimResult) -> 'TurnSimulationMetrics':
        """Compute every metric; the run must contain at least one attack."""
        damages = result.damage_per_turn  # non-empty: TurnsSimResult guarantees a turn
        attacks = result.all_attacks
        if not attacks:
            raise ReportingValidationError(
                'TurnSimulationMetrics requires at least one attack across all turns'
            )

        return cls(
            total_damage=sum(damages),
            max_damage=max(damages),
            mean_damage=float(mean(damages)),
            stddev_damage=stdev(damages) if len(damages) > 1 else 0.0,
            median_damage=float(median(damages)),
            p90_damage=percentile(damages, p=90),
            p95_damage=percentile(damages, p=95),
            zero_damage_rate=_fraction(damages, lambda d: d == 0),
            hit_rate=_fraction(attacks, _is_hit),
            crit_rate=_fraction(attacks, lambda a: a.hit_outcome == HitOutcome.CRIT),
            miss_rate=_fraction(attacks, lambda a: a.hit_outcome == HitOutcome.MISS),
            nat1_rate=_fraction(
                attacks, lambda a: a.attack_roll_result.natural_roll == 1
            ),
        )

    @property
    def summary(self) -> str:
        """Human-readable, column-aligned table of the metrics."""
        pairs: list[tuple[str, str]] = [
            ('DPR/DPT (Mean damage)', f'{self.mean_damage:.2f}'),
            ('DPR/DPT (Stddev damage)', f'{self.stddev_damage:.2f}'),
            ('DPR/DPT (Median damage)', f'{self.median_damage:.2f}'),
            ('P90 damage', f'{self.p90_damage:.2f}'),
            ('P95 damage', f'{self.p95_damage:.2f}'),
            ('Max single turn damage', str(self.max_damage)),
            ('Zero damage rate', f'{self.zero_damage_rate:.2%}'),
            ('Hit rate', f'{self.hit_rate:.2%}'),
            ('Crit rate', f'{self.crit_rate:.2%}'),
            ('Miss rate', f'{self.miss_rate:.2%}'),
            ('Nat1 rate', f'{self.nat1_rate:.2%}'),
        ]

        label_width = max(len(label) for label, _ in pairs)
        value_width = max(len(value) for _, value in pairs)
        return '\n'.join(
            f'{label:<{label_width}} : {value:>{value_width}}' for label, value in pairs
        )


def _is_hit(attack: AttackResult) -> bool:
    return attack.hit_outcome in (HitOutcome.HIT, HitOutcome.CRIT)


def _fraction[T](items: Sequence[T], predicate: Callable[[T], bool]) -> float:
    return sum(1 for item in items if predicate(item)) / len(items)
