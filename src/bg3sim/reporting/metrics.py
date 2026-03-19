from dataclasses import dataclass
from statistics import mean, median, stdev
from typing import Sequence

from bg3sim.domain.attacks import AttackResult
from bg3sim.domain.turns import TurnResult
from bg3sim.domain.types import HitOutcome
from bg3sim.engine.simulation import TurnsSimResult
from bg3sim.reporting.exceptions import ReportingValidationError
from bg3sim.reporting.math import percentile


def _all_attacks(turns: Sequence[TurnResult]) -> Sequence[AttackResult]:
    """Get every attack executed during *turns* as a flat sequence."""

    return [a for t in turns for a in t.attacks]


def total_damage(turns: Sequence[TurnResult]) -> float:
    """Sum of damage across all attacks in all turns in *turns*."""
    attacks = _all_attacks(turns)
    return sum(a.total_damage for a in attacks)


def max_damage(turns: Sequence[TurnResult]) -> int | None:
    """
    Maximum damage dealt in any single turn of sequence *turns*.

    Returns ``None`` if *turns* is empty; otherwise the maximum of
    ``TurnResult.total_damage`` values.  (Because ``max`` is undefined on an
    empty iterable we cannot default to ``0`` in that case.)
    """

    if not turns:
        return None

    return max(t.total_damage for t in turns)


def mean_damage(turns: Sequence[TurnResult]) -> float | None:
    """Average damage per turn across all turns in *turns*.

    Returns ``None`` when no turns are supplied; otherwise performs a
    standard arithmetic mean.  If all provided turns contain zero damage, the
    result will naturally be ``0.0``.
    """
    if not turns:
        return None

    return mean(t.total_damage for t in turns)


def median_damage(turns: Sequence[TurnResult]) -> float | None:
    """Median damage per turn across all turns in *turns*.

    Returns ``None`` when no turns are supplied; otherwise performs a standard
    median calculation.  If all provided turns contain zero damage, the result
    will naturally be ``0.0``.
    """
    if not turns:
        return None

    return median(t.total_damage for t in turns)


def stddev_damage(turns: Sequence[TurnResult]) -> float | None:
    """Sample standard deviation of damage per turn across all turns in *turns*.

    Returns ``None`` for an empty input and ``0.0`` when a single turn is
    provided, matching the practical behavior expected by downstream reporting.
    """
    if not turns:
        return None

    values = [t.total_damage for t in turns]
    if len(values) == 1:
        return 0.0

    return stdev(values)


def p90_damage(turns: Sequence[TurnResult]) -> float | None:
    """90‑th percentile of damage per turn across all turns in *turns*.

    Returns ``None`` when no turns are supplied; otherwise performs a standard
    percentile calculation.  If all provided turns contain zero damage, the
    result will naturally be ``0.0``.
    """
    if not turns:
        return None

    return percentile([t.total_damage for t in turns], p=90)


def p95_damage(turns: Sequence[TurnResult]) -> float | None:
    """95‑th percentile of damage per turn across all turns in *turns*.

    Returns ``None`` when no turns are supplied; otherwise performs a standard
    percentile calculation.  If all provided turns contain zero damage, the
    result will naturally be ``0.0``.
    """
    if not turns:
        return None

    return percentile([t.total_damage for t in turns], p=95)


def zero_damage_rate(turns: Sequence[TurnResult]) -> float:
    """Fraction of turns in *turns* that dealt zero damage."""

    if not turns:
        return 0.0

    count = sum(1 for t in turns if t.total_damage == 0)
    return count / len(turns)


def hit_rate(turns: Sequence[TurnResult]) -> float:
    """Fraction of attacks in *turns* that were hits (including crits)."""

    attacks = _all_attacks(turns)
    if not attacks:
        return 0.0

    hits = (HitOutcome.HIT, HitOutcome.CRIT)
    count = sum(1 for a in attacks if a.hit_outcome in hits)
    return count / len(attacks)


def crit_rate(turns: Sequence[TurnResult]) -> float:
    """Fraction of attacks in *turns* that were critical hits."""

    attacks = _all_attacks(turns)
    if not attacks:
        return 0.0

    count = sum(1 for a in attacks if a.hit_outcome == HitOutcome.CRIT)
    return count / len(attacks)


def miss_rate(turns: Sequence[TurnResult]) -> float:
    """Fraction of attacks in *turns* that missed."""

    attacks = _all_attacks(turns)
    if not attacks:
        return 0.0

    count = sum(1 for a in attacks if a.hit_outcome == HitOutcome.MISS)
    return count / len(attacks)


def nat1_rate(turns: Sequence[TurnResult]) -> float:
    """Fraction of attacks in *turns* with natural attack rolls equal to 1."""

    attacks = _all_attacks(turns)
    if not attacks:
        return 0.0

    count = sum(1 for a in attacks if a.attack_roll_result.natural_roll == 1)
    return count / len(attacks)


@dataclass
class TurnSimulationMetrics:
    """Aggregate statistics about a simulation result.

    Wraps :class:`TurnsSimResult` and performs a single pass over the data to
    compute frequently‑used metrics.  ``TurnsSimResult`` itself validates that
    the underlying turn list is non‑empty, so this class has no additional
    input checks.
    """

    turn_sim_result: TurnsSimResult
    _calculated: bool = False

    # The following attributes are filled in by :meth:`_compute`.
    _total_damage: int | None = None
    _max_damage: int | None = None
    _mean_damage: float | None = None
    _stddev_damage: float | None = None
    _median_damage: float | None = None
    _p90_damage: float | None = None
    _p95_damage: float | None = None
    _zero_damage_rate: float | None = None
    _hit_rate: float | None = None
    _crit_rate: float | None = None
    _miss_rate: float | None = None
    _nat1_rate: float | None = None

    def __post_init__(self) -> None:
        if not self.turn_sim_result.turns:
            raise ReportingValidationError(
                'TurnSimulationMetrics requires at least one turn'
            )

        if not self.turn_sim_result.all_attacks:
            raise ReportingValidationError(
                'TurnSimulationMetrics requires at least one attack across all turns'
            )

    # ------------------------------------------------------------------
    def calculate(self) -> 'TurnSimulationMetrics':
        """Perform the bulk calculation, if not already done.

        Returns ``self`` to allow a fluent/one‑liner usage such as::

            tm = TurnSimulationMetrics(turns).calculate()

        The method is idempotent; repeated calls are cheap.  It is exposed in
        case a client wants to pre‑warm the metrics before accessing any
        property (e.g. to parallelise computation or measure the time).
        """
        if self._calculated:
            return self

        self._calculate()
        self._calculated = True
        return self

    def _calculate(self) -> None:
        # damage-related stats
        self._total_damage = total_damage(self.turn_sim_result.turns)
        self._max_damage = max_damage(self.turn_sim_result.turns)
        self._mean_damage = mean_damage(self.turn_sim_result.turns)
        self._stddev_damage = stddev_damage(self.turn_sim_result.turns)
        self._median_damage = median_damage(self.turn_sim_result.turns)
        self._p90_damage = p90_damage(self.turn_sim_result.turns)
        self._p95_damage = p95_damage(self.turn_sim_result.turns)
        self._zero_damage_rate = zero_damage_rate(self.turn_sim_result.turns)
        self._hit_rate = hit_rate(self.turn_sim_result.turns)
        self._crit_rate = crit_rate(self.turn_sim_result.turns)
        self._miss_rate = miss_rate(self.turn_sim_result.turns)
        self._nat1_rate = nat1_rate(self.turn_sim_result.turns)

    # ------------------------------------------------------------------
    @property
    def total_damage(self) -> int:
        if self._total_damage is None:
            raise ReportingValidationError(
                'Metrics not calculated yet, call calculate() first'
            )
        return self._total_damage

    @property
    def max_damage(self) -> int:
        if self._max_damage is None:
            raise ReportingValidationError(
                'Metrics not calculated yet, call calculate() first'
            )
        return self._max_damage

    @property
    def mean_damage(self) -> float:
        if self._mean_damage is None:
            raise ReportingValidationError(
                'Metrics not calculated yet, call calculate() first'
            )
        return self._mean_damage

    @property
    def stddev_damage(self) -> float:
        if self._stddev_damage is None:
            raise ReportingValidationError(
                'Metrics not calculated yet, call calculate() first'
            )
        return self._stddev_damage

    @property
    def median_damage(self) -> float:
        if self._median_damage is None:
            raise ReportingValidationError(
                'Metrics not calculated yet, call calculate() first'
            )
        return self._median_damage

    @property
    def p90_damage(self) -> float:
        if self._p90_damage is None:
            raise ReportingValidationError(
                'Metrics not calculated yet, call calculate() first'
            )
        return self._p90_damage

    @property
    def p95_damage(self) -> float:
        if self._p95_damage is None:
            raise ReportingValidationError(
                'Metrics not calculated yet, call calculate() first'
            )
        return self._p95_damage

    @property
    def zero_damage_rate(self) -> float:
        if self._zero_damage_rate is None:
            raise ReportingValidationError(
                'Metrics not calculated yet, call calculate() first'
            )
        return self._zero_damage_rate

    @property
    def hit_rate(self) -> float:
        if self._hit_rate is None:
            raise ReportingValidationError(
                'Metrics not calculated yet, call calculate() first'
            )
        return self._hit_rate

    @property
    def crit_rate(self) -> float:
        if self._crit_rate is None:
            raise ReportingValidationError(
                'Metrics not calculated yet, call calculate() first'
            )
        return self._crit_rate

    @property
    def miss_rate(self) -> float:
        if self._miss_rate is None:
            raise ReportingValidationError(
                'Metrics not calculated yet, call calculate() first'
            )
        return self._miss_rate

    @property
    def nat1_rate(self) -> float:
        if self._nat1_rate is None:
            raise ReportingValidationError(
                'Metrics not calculated yet, call calculate() first'
            )
        return self._nat1_rate

    @property
    def summary(self) -> str:
        """A human‑readable summary of the calculated metrics.

        The returned string is suitable for logging or quick inspection.  By
        implementing this as a *property* rather than a method we keep the
        API consistent with the other statistics attributes (``total_damage``
        etc.); the caller still has to call ``calculate()`` first, and an
        attempt to access ``.summary`` early raises the same
        ``ReportingValidationError``.
        ``summary()`` as a method would also be acceptable, but there’s no
        parameterisation needed and treating it like an attribute feels more
        natural for simple reporting information.
        """
        if not self._calculated:
            raise ReportingValidationError(
                'Metrics not calculated yet, call calculate() first'
            )

        # build the lines first; values are formatted independently so that we
        # can figure out the maximum width of the value column and right‑justify
        # everything.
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

        # determine column widths
        label_width = max(len(lbl) for lbl, _ in pairs)
        value_width = max(len(val) for _, val in pairs)

        lines: list[str] = []
        for lbl, val in pairs:
            lines.append(f'{lbl:<{label_width}} : {val:>{value_width}}')

        return '\n'.join(lines)
