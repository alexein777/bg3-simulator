from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field

from bg3sim.domain.sources import SourceRef
from bg3sim.reporting.metrics import TurnSimulationMetrics


@dataclass(frozen=True, slots=True)
class TurnSimulationResult:
    metrics: TurnSimulationMetrics
    sample_size: int
    seed: int | None = None
    # Mean damage per turn contributed by each source.
    damage_by_source: Mapping[SourceRef, float] = field(default_factory=dict)


@dataclass(frozen=True, slots=True)
class AcSweepRowResult:
    ac: int
    metrics: TurnSimulationMetrics
    sample_size: int


@dataclass(frozen=True, slots=True)
class AcSweepResult:
    rows: Sequence[AcSweepRowResult]
    seed: int | None = None
