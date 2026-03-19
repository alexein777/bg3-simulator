from dataclasses import dataclass

from bg3sim.reporting.metrics import TurnSimulationMetrics


@dataclass(frozen=True, slots=True)
class TurnSimulationResult:
    metrics: TurnSimulationMetrics
    sample_size: int
    seed: int | None = None


@dataclass(frozen=True, slots=True)
class AcSweepRowResult:
    ac: int
    metrics: TurnSimulationMetrics
    sample_size: int


@dataclass(frozen=True, slots=True)
class AcSweepResult:
    rows: list[AcSweepRowResult]
    seed: int | None = None
