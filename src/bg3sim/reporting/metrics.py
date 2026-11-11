"""Summary statistics of a simulation run: per-turn damage and per-attack rates."""

from collections.abc import Iterable
from dataclasses import dataclass
from statistics import mean, median, stdev
from typing import assert_never

from bg3sim.domain.sources import SourceRef
from bg3sim.domain.turns import TurnResult
from bg3sim.domain.types import HitOutcome
from bg3sim.engine.simulation import TurnsSimResult
from bg3sim.reporting.exceptions import ReportingValidationError
from bg3sim.reporting.math import percentile


@dataclass(frozen=True, slots=True)
class TurnSimulationMetrics:
    """
    Summary statistics of one simulation run. Build with :meth:`from_result`.

    Damage statistics are per turn (DPR), and include saving throws' damage.
    Rates are per attack roll, except ``zero_damage_rate``, which is the
    fraction of turns that dealt no damage.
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
        return TurnStats.of(result.turns).metrics()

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


class TurnStats:
    """
    Running totals over turns, added one at a time, so a long run needn't keep
    every ``TurnResult``: only each turn's total damage (an int) is stored, for
    the median and percentiles. Gives exactly the numbers of ``from_result``.
    """

    def __init__(self) -> None:
        self._damages: list[int] = []
        self._attacks = 0
        self._hits = 0
        self._crits = 0
        self._misses = 0
        self._nat1s = 0
        # Keyed by id(source): hashing a SourceRef runs Python code, and the
        # same few source objects recur every turn. _sources keeps each object
        # alive, so its id can't be reused; equal sources merge at the end.
        self._sources: dict[int, SourceRef] = {}
        self._damage_by_source_id: dict[int, int] = {}

    @classmethod
    def of(cls, turns: Iterable[TurnResult]) -> 'TurnStats':
        stats = cls()
        for turn in turns:
            stats.add(turn)
        return stats

    def add(self, turn: TurnResult) -> None:
        sources, by_source_id = self._sources, self._damage_by_source_id
        turn_damage = 0
        for attack in turn.attacks:
            roll = attack.attack_roll_result
            self._attacks += 1
            match roll.hit_outcome:
                case HitOutcome.HIT:
                    self._hits += 1
                case HitOutcome.CRIT:
                    self._hits += 1
                    self._crits += 1
                case HitOutcome.MISS:
                    self._misses += 1
                case _:
                    assert_never(roll.hit_outcome)
            if roll.natural_roll == 1:
                self._nat1s += 1
            for c in attack.damage_result.contributions:
                turn_damage += c.amount
                key = id(c.source)
                if key not in sources:
                    sources[key] = c.source
                by_source_id[key] = by_source_id.get(key, 0) + c.amount
        # Saves add damage, but no attack rolls (save statistics come later).
        for save in turn.saves:
            for c in save.damage_result.contributions:
                turn_damage += c.amount
                key = id(c.source)
                if key not in sources:
                    sources[key] = c.source
                by_source_id[key] = by_source_id.get(key, 0) + c.amount
        self._damages.append(turn_damage)

    def metrics(self) -> TurnSimulationMetrics:
        """Every metric of the turns so far; they must include an attack."""
        damages = self._damages
        if not self._attacks:
            raise ReportingValidationError(
                'TurnSimulationMetrics requires at least one attack across all turns'
            )

        return TurnSimulationMetrics(
            total_damage=sum(damages),
            max_damage=max(damages),
            mean_damage=float(mean(damages)),
            stddev_damage=stdev(damages) if len(damages) > 1 else 0.0,
            median_damage=float(median(damages)),
            p90_damage=percentile(damages, p=90),
            p95_damage=percentile(damages, p=95),
            zero_damage_rate=damages.count(0) / len(damages),
            hit_rate=self._hits / self._attacks,
            crit_rate=self._crits / self._attacks,
            miss_rate=self._misses / self._attacks,
            nat1_rate=self._nat1s / self._attacks,
        )

    def mean_damage_by_source(self) -> dict[SourceRef, float]:
        """
        Mean damage per turn from each source, in first-seen order; the same
        as ``aggregate.mean_damage_by_source`` of the whole run.
        """
        totals: dict[SourceRef, int] = {}
        for key, amount in self._damage_by_source_id.items():
            source = self._sources[key]
            totals[source] = totals.get(source, 0) + amount
        n_turns = len(self._damages)
        return {src: total / n_turns for src, total in totals.items()}
