from pydantic import BaseModel, ConfigDict, Field

from bg3sim.api.schemas.common import (
    DamageDistributionStatsResponse,
    TurnMetricsResponse,
)
from bg3sim.application.dto.simulation_results import (
    AcSweepResult,
    TurnSimulationResult,
)


class TurnSimulationRequestSchema(BaseModel):
    model_config = ConfigDict(extra='forbid')

    iterations: int = Field(default=10_000, ge=1, le=2_000_000)
    seed: int | None = Field(default=None)
    target_ac: int = Field(ge=1, le=40)


class TurnSimulationResponseSchema(BaseModel):
    model_config = ConfigDict(extra='forbid')

    sample_size: int
    seed: int | None = None
    metrics: TurnMetricsResponse
    distribution: DamageDistributionStatsResponse

    @classmethod
    def from_application_result(
        cls, result: TurnSimulationResult
    ) -> 'TurnSimulationResponseSchema':
        return cls(
            sample_size=result.sample_size,
            seed=result.seed,
            metrics=TurnMetricsResponse(
                mean_damage=result.metrics.mean_damage,
                median_damage=result.metrics.median_damage,
                p90_damage=result.metrics.p90_damage,
                p95_damage=result.metrics.p95_damage,
                max_damage=result.metrics.max_damage,
                total_damage=result.metrics.total_damage,
                zero_damage_rate=result.metrics.zero_damage_rate,
                hit_rate=result.metrics.hit_rate,
                crit_rate=result.metrics.crit_rate,
                miss_rate=result.metrics.miss_rate,
                nat1_rate=result.metrics.nat1_rate,
            ),
            distribution=DamageDistributionStatsResponse(
                std=result.distribution.std,
                min=result.distribution.min,
                max=result.distribution.max,
            ),
        )


class AcSweepRequestSchema(BaseModel):
    model_config = ConfigDict(extra='forbid')

    iterations: int = Field(default=10_000, ge=1, le=2_000_000)
    seed: int | None = Field(default=None)
    ac_values: list[int] = Field(min_length=1)


class AcSweepRowResponseSchema(BaseModel):
    model_config = ConfigDict(extra='forbid')

    ac: int
    sample_size: int
    metrics: TurnMetricsResponse
    distribution: DamageDistributionStatsResponse


class AcSweepResponseSchema(BaseModel):
    model_config = ConfigDict(extra='forbid')

    rows: list[AcSweepRowResponseSchema]
    seed: int | None = None

    @classmethod
    def from_application_result(cls, result: AcSweepResult) -> 'AcSweepResponseSchema':
        return cls(
            seed=result.seed,
            rows=[
                AcSweepRowResponseSchema(
                    ac=row.ac,
                    sample_size=row.sample_size,
                    metrics=TurnMetricsResponse(
                        mean_damage=row.metrics.mean_damage,
                        median_damage=row.metrics.median_damage,
                        p90_damage=row.metrics.p90_damage,
                        p95_damage=row.metrics.p95_damage,
                        max_damage=row.metrics.max_damage,
                        total_damage=row.metrics.total_damage,
                        zero_damage_rate=row.metrics.zero_damage_rate,
                        hit_rate=row.metrics.hit_rate,
                        crit_rate=row.metrics.crit_rate,
                        miss_rate=row.metrics.miss_rate,
                        nat1_rate=row.metrics.nat1_rate,
                    ),
                    distribution=DamageDistributionStatsResponse(
                        std=row.distribution.std,
                        min=row.distribution.min,
                        max=row.distribution.max,
                    ),
                )
                for row in result.rows
            ],
        )
