from pydantic import Field

from bg3sim.api.schemas.common import StrictModel, TurnMetricsResponse
from bg3sim.application.dto.simulation_results import (
    AcSweepResult,
    TurnSimulationResult,
)
from bg3sim.domain.sources import SourceKind
from bg3sim.domain.turns import ActionType
from bg3sim.domain.types import DamageType, RollMode

# ---------------------------------------------------------------------------
# Turn plan (request side). Cross-field rules (e.g. "a damage component needs
# dice or a positive flat bonus") are enforced by the domain constructors and
# surface as 422 invalid_input errors.
# ---------------------------------------------------------------------------


class SourceRefRequestSchema(StrictModel):
    kind: SourceKind
    name: str
    description: str = ''
    tags: list[str] = Field(default_factory=list)


class AttackBonusComponentRequestSchema(StrictModel):
    source: SourceRefRequestSchema
    flat: int = 0
    pool_label: str | None = None


class AttackBonusRequestSchema(StrictModel):
    components: list[AttackBonusComponentRequestSchema] = Field(min_length=1)


class DamageComponentRequestSchema(StrictModel):
    source: SourceRefRequestSchema
    flat_bonus: int = 0
    pool_label: str | None = None
    damage_type: DamageType = DamageType.UNTYPED


class DamageProfileRequestSchema(StrictModel):
    components: list[DamageComponentRequestSchema] = Field(min_length=1)


class D20TestSpecRequestSchema(StrictModel):
    mode: RollMode = RollMode.NORMAL
    halfling_luck: bool = False


class AttackProfileRequestSchema(StrictModel):
    name: str
    attack_bonus: AttackBonusRequestSchema
    damage: DamageProfileRequestSchema
    spec: D20TestSpecRequestSchema = Field(default_factory=D20TestSpecRequestSchema)
    crit_min: int = Field(default=20, ge=1, le=20)


class ActionCostRequestSchema(StrictModel):
    kind: ActionType
    amount: int = Field(default=1, ge=1)


class TurnStepRequestSchema(StrictModel):
    name: str
    cost: ActionCostRequestSchema
    attack: AttackProfileRequestSchema


class TurnPlanRequestSchema(StrictModel):
    steps: list[TurnStepRequestSchema] = Field(min_length=1)


class TurnBudgetSpecRequestSchema(StrictModel):
    actions: int = Field(default=1, ge=0)
    bonus_actions: int = Field(default=1, ge=0)


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------


class TurnSimulationRequestSchema(StrictModel):
    iterations: int = Field(default=10_000, ge=1, le=2_000_000)
    seed: int | None = None
    target_ac: int = Field(ge=1, le=40)
    plan: TurnPlanRequestSchema | None = None
    budget_spec: TurnBudgetSpecRequestSchema | None = None


class TurnSimulationResponseSchema(StrictModel):
    sample_size: int
    seed: int | None = None
    metrics: TurnMetricsResponse

    @classmethod
    def from_application_result(
        cls, result: TurnSimulationResult
    ) -> 'TurnSimulationResponseSchema':
        return cls(
            sample_size=result.sample_size,
            seed=result.seed,
            metrics=TurnMetricsResponse.from_metrics(result.metrics),
        )


class AcSweepRequestSchema(StrictModel):
    iterations: int = Field(default=10_000, ge=1, le=2_000_000)
    seed: int | None = None
    ac_values: list[int] = Field(min_length=1)


class AcSweepRowResponseSchema(StrictModel):
    ac: int
    sample_size: int
    metrics: TurnMetricsResponse


class AcSweepResponseSchema(StrictModel):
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
                    metrics=TurnMetricsResponse.from_metrics(row.metrics),
                )
                for row in result.rows
            ],
        )
