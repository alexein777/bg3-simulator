from pydantic import BaseModel, ConfigDict


class DamageDistributionStatsResponse(BaseModel):
    model_config = ConfigDict(extra='forbid')

    std: float | None = None
    min: float | None = None
    max: float | None = None


class TurnMetricsResponse(BaseModel):
    model_config = ConfigDict(extra='forbid')

    mean_damage: float
    median_damage: float
    p90_damage: float
    p95_damage: float
    max_damage: int
    total_damage: int
    zero_damage_rate: float
    hit_rate: float
    crit_rate: float
    miss_rate: float
    nat1_rate: float
