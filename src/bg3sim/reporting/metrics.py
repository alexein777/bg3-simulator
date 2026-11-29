"""
Summary statistics of a simulation run: per-turn damage, per-attack-roll
rates, and per-save statistics.
"""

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

    Damage statistics are per turn (DPR), and include saving throws' damage;
    ``zero_damage_rate`` is the fraction of turns that dealt no damage.

    The attack statistics (``hit_rate`` to ``nat1_rate``) are per attack roll,
    and ``None`` when the run made none. The save statistics are kept apart
    (roadmap S11s): ``failed_save_rate`` is per saving throw the target made,
    and ``mean_damage_per_save`` is the damage it took from each, after
    halving and its defenses. Both are ``None`` when it made none.
    """

    total_damage: int
    max_damage: int
    mean_damage: float
    stddev_damage: float
    median_damage: float
    p90_damage: float
    p95_damage: float
    zero_damage_rate: float
    hit_rate: float | None
    crit_rate: float | None
    miss_rate: float | None
    nat1_rate: float | None
    failed_save_rate: float | None
    mean_damage_per_save: float | None

    @classmethod
    def from_result(cls, result: TurnsSimResult) -> 'TurnSimulationMetrics':
        """Every metric; the run must contain an attack roll or a save."""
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
            ('Hit rate', _percent(self.hit_rate)),
            ('Crit rate', _percent(self.crit_rate)),
            ('Miss rate', _percent(self.miss_rate)),
            ('Nat1 rate', _percent(self.nat1_rate)),
            ('Failed save rate', _percent(self.failed_save_rate)),
            (
                'Mean damage per save',
                'n/a'
                if self.mean_damage_per_save is None
                else f'{self.mean_damage_per_save:.2f}',
            ),
        ]

        label_width = max(len(label) for label, _ in pairs)
        value_width = max(len(value) for _, value in pairs)
        return '\n'.join(
            f'{label:<{label_width}} : {value:>{value_width}}' for label, value in pairs
        )


def _percent(rate: float | None) -> str:
    return 'n/a' if rate is None else f'{rate:.2%}'


def _rate(count: int, total: int) -> float | None:
    """``count`` out of ``total``, or ``None`` when there was nothing to count."""
    return count / total if total else None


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
        self._saves = 0
        self._failed_saves = 0
        self._save_damage = 0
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
        # Saves add damage and their own statistics, never attack rolls.
        for save in turn.saves:
            self._saves += 1
            if not save.succeeded:
                self._failed_saves += 1
            for c in save.damage_result.contributions:
                turn_damage += c.amount
                self._save_damage += c.amount
                key = id(c.source)
                if key not in sources:
                    sources[key] = c.source
                by_source_id[key] = by_source_id.get(key, 0) + c.amount
        self._damages.append(turn_damage)

    def metrics(self) -> TurnSimulationMetrics:
        """Every metric of the turns so far: they need an attack roll or a save."""
        damages = self._damages
        attacks, saves = self._attacks, self._saves
        if not attacks and not saves:
            raise ReportingValidationError(
                'TurnSimulationMetrics requires at least one attack roll or '
                'saving throw across all turns'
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
            hit_rate=_rate(self._hits, attacks),
            crit_rate=_rate(self._crits, attacks),
            miss_rate=_rate(self._misses, attacks),
            nat1_rate=_rate(self._nat1s, attacks),
            failed_save_rate=_rate(self._failed_saves, saves),
            mean_damage_per_save=self._save_damage / saves if saves else None,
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
