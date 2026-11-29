from pydantic import BaseModel, ConfigDict

from bg3sim.reporting.metrics import TurnSimulationMetrics


class StrictModel(BaseModel):
    """Base for API schemas: unknown fields are rejected (422)."""

    model_config = ConfigDict(extra='forbid')


class TurnMetricsResponse(StrictModel):
    mean_damage: float
    stddev_damage: float
    median_damage: float
    p90_damage: float
    p95_damage: float
    max_damage: int
    total_damage: int
    zero_damage_rate: float
    # Per attack roll; null when the run made none.
    hit_rate: float | None
    crit_rate: float | None
    miss_rate: float | None
    nat1_rate: float | None
    # Per saving throw the target made; null when it made none.
    failed_save_rate: float | None
    mean_damage_per_save: float | None

    @classmethod
    def from_metrics(cls, metrics: TurnSimulationMetrics) -> 'TurnMetricsResponse':
        return cls(
            mean_damage=metrics.mean_damage,
            stddev_damage=metrics.stddev_damage,
            median_damage=metrics.median_damage,
            p90_damage=metrics.p90_damage,
            p95_damage=metrics.p95_damage,
            max_damage=metrics.max_damage,
            total_damage=metrics.total_damage,
            zero_damage_rate=metrics.zero_damage_rate,
            hit_rate=metrics.hit_rate,
            crit_rate=metrics.crit_rate,
            miss_rate=metrics.miss_rate,
            nat1_rate=metrics.nat1_rate,
            failed_save_rate=metrics.failed_save_rate,
            mean_damage_per_save=metrics.mean_damage_per_save,
        )
