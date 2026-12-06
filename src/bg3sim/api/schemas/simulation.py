from collections.abc import Mapping
from enum import Enum
from typing import Annotated

from pydantic import Field, field_validator, model_validator

from bg3sim.api.schemas.common import StrictModel, TurnMetricsResponse
from bg3sim.application.dto.simulation_results import (
    AcSweepResult,
    TurnSimulationResult,
)
from bg3sim.domain.saves import SaveOnSuccess
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.turns import ActionType
from bg3sim.domain.types import Ability, DamageType, RollMode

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


class DamageDiceModifier(Enum):
    """
    BG3 features that change how damage dice roll (see docs/rules/mechanics.md).
    They always apply in this declaration order, whatever order a request lists
    them in: Great Weapon Fighting rerolls first, then Savage Attacker.
    """

    GREAT_WEAPON_FIGHTING = 'great_weapon_fighting'
    SAVAGE_ATTACKER = 'savage_attacker'


class DamageComponentRequestSchema(StrictModel):
    source: SourceRefRequestSchema
    flat_bonus: int = 0
    pool_label: str | None = None
    damage_type: DamageType = DamageType.UNTYPED
    dice_modifiers: list[DamageDiceModifier] = Field(default_factory=list)

    @field_validator('dice_modifiers')
    @classmethod
    def _modifiers_are_unique(
        cls, modifiers: list[DamageDiceModifier]
    ) -> list[DamageDiceModifier]:
        if len(set(modifiers)) != len(modifiers):
            raise ValueError('dice_modifiers must not repeat a modifier')
        return modifiers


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
    # Once-per-turn riders such as Sneak Attack (see AttackProfile).
    once_per_turn_damage: list[DamageComponentRequestSchema] = Field(
        default_factory=list
    )


MAX_SAVE_DC = 50


class SaveProfileRequestSchema(StrictModel):
    """
    An effect the target saves against (see SaveProfile): it takes ``damage``
    on a failure, and half or none on a success. ``spec`` is the target's roll.
    """

    name: str
    dc: int = Field(ge=1, le=MAX_SAVE_DC)
    ability: Ability
    damage: DamageProfileRequestSchema
    on_success: SaveOnSuccess
    spec: D20TestSpecRequestSchema = Field(default_factory=D20TestSpecRequestSchema)


class ActionCostRequestSchema(StrictModel):
    kind: ActionType
    amount: int = Field(default=1, ge=1)


MAX_ATTACK_COUNT = 20


class TurnStepRequestSchema(StrictModel):
    """One step: it makes attack rolls (``attack``) or forces a save (``save``)."""

    name: str
    cost: ActionCostRequestSchema
    attack: AttackProfileRequestSchema | None = None
    # Attack rolls for the one cost, e.g. Eldritch Blast's beams (see TurnStep).
    attack_count: int = Field(default=1, ge=1, le=MAX_ATTACK_COUNT)
    save: SaveProfileRequestSchema | None = None

    @model_validator(mode='after')
    def _attack_or_save(self) -> 'TurnStepRequestSchema':
        if (self.attack is None) == (self.save is None):
            raise ValueError('a step needs exactly one of attack and save')
        return self


class TurnPlanRequestSchema(StrictModel):
    steps: list[TurnStepRequestSchema] = Field(min_length=1)


class TurnBudgetSpecRequestSchema(StrictModel):
    actions: int = Field(default=1, ge=0)
    bonus_actions: int = Field(default=1, ge=0)


class TargetDefensesRequestSchema(StrictModel):
    """
    Damage types the target resists, is vulnerable to, or is immune to. A type
    may be in several lists; BG3's rules resolve it (see docs/rules/mechanics.md).
    Untyped damage can't be listed: the domain rejects it as invalid input.
    """

    resistances: list[DamageType] = Field(default_factory=list)
    vulnerabilities: list[DamageType] = Field(default_factory=list)
    immunities: list[DamageType] = Field(default_factory=list)

    @field_validator('resistances', 'vulnerabilities', 'immunities')
    @classmethod
    def _types_are_unique(cls, types: list[DamageType]) -> list[DamageType]:
        if len(set(types)) != len(types):
            raise ValueError('a damage type must not repeat within a list')
        return types


# Generous bounds: BG3 creatures' save bonuses stay well inside them.
SaveBonus = Annotated[int, Field(ge=-10, le=30)]


class TargetSavesRequestSchema(StrictModel):
    """The target's saving throw bonus for each ability; +0 when omitted."""

    strength: SaveBonus = 0
    dexterity: SaveBonus = 0
    constitution: SaveBonus = 0
    intelligence: SaveBonus = 0
    wisdom: SaveBonus = 0
    charisma: SaveBonus = 0


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------


TargetAc = Annotated[int, Field(ge=1, le=40)]
MAX_SWEEP_AC_VALUES = 40


class TurnSimulationRequestSchema(StrictModel):
    iterations: int = Field(default=10_000, ge=1, le=2_000_000)
    seed: int | None = None
    target_ac: TargetAc
    plan: TurnPlanRequestSchema | None = None
    budget_spec: TurnBudgetSpecRequestSchema | None = None
    # None or omitted: the target takes every damage type in full.
    target_defenses: TargetDefensesRequestSchema | None = None
    # None or omitted: +0 to every save.
    target_saves: TargetSavesRequestSchema | None = None


class SourceDamageResponseSchema(StrictModel):
    """Mean damage per turn contributed by one source."""

    kind: SourceKind
    name: str
    mean_damage: float

    @classmethod
    def rows_from(
        cls, damage_by_source: Mapping[SourceRef, float]
    ) -> list['SourceDamageResponseSchema']:
        """Rows sorted by damage (highest first), then by kind and name."""
        ordered = sorted(
            damage_by_source.items(),
            key=lambda item: (-item[1], item[0].kind.value, item[0].name),
        )
        return [
            cls(kind=source.kind, name=source.name, mean_damage=mean_damage)
            for source, mean_damage in ordered
        ]


class TurnSimulationResponseSchema(StrictModel):
    sample_size: int
    seed: int | None = None
    metrics: TurnMetricsResponse
    damage_by_source: list[SourceDamageResponseSchema] = Field(default_factory=list)

    @classmethod
    def from_application_result(
        cls, result: TurnSimulationResult
    ) -> 'TurnSimulationResponseSchema':
        return cls(
            sample_size=result.sample_size,
            seed=result.seed,
            metrics=TurnMetricsResponse.from_metrics(result.metrics),
            damage_by_source=SourceDamageResponseSchema.rows_from(
                result.damage_by_source
            ),
        )


class AcSweepRequestSchema(StrictModel):
    """Iterations are per AC, so a sweep simulates iterations x len(ac_values)."""

    iterations: int = Field(default=10_000, ge=1, le=2_000_000)
    seed: int | None = None
    ac_values: list[TargetAc] = Field(min_length=1, max_length=MAX_SWEEP_AC_VALUES)
    plan: TurnPlanRequestSchema | None = None
    budget_spec: TurnBudgetSpecRequestSchema | None = None
    # The same at every AC. None or omitted: no defenses.
    target_defenses: TargetDefensesRequestSchema | None = None
    # The same at every AC. None or omitted: +0 to every save.
    target_saves: TargetSavesRequestSchema | None = None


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
