"""Translate validated request schemas into domain objects.

Domain constructors enforce cross-field rules and raise InvalidInputError,
which the API maps to 422.
"""

from bg3sim.api.schemas.simulation import (
    AttackBonusComponentRequestSchema,
    AttackProfileRequestSchema,
    DamageComponentRequestSchema,
    SourceRefRequestSchema,
    TurnBudgetSpecRequestSchema,
    TurnPlanRequestSchema,
    TurnStepRequestSchema,
)
from bg3sim.domain.attacks import AttackBonus, AttackBonusComponent, AttackProfile
from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.damages import DamageComponent, DamageProfile
from bg3sim.domain.dice import DicePool
from bg3sim.domain.sources import SourceRef
from bg3sim.domain.turns import ActionCost, TurnBudgetSpec, TurnPlan, TurnStep


def to_turn_plan(schema: TurnPlanRequestSchema) -> TurnPlan:
    return TurnPlan(steps=[_to_turn_step(step) for step in schema.steps])


def to_budget_spec(schema: TurnBudgetSpecRequestSchema) -> TurnBudgetSpec:
    return TurnBudgetSpec(actions=schema.actions, bonus_actions=schema.bonus_actions)


def _to_turn_step(schema: TurnStepRequestSchema) -> TurnStep:
    return TurnStep(
        name=schema.name,
        cost=ActionCost(kind=schema.cost.kind, amount=schema.cost.amount),
        attack=_to_attack_profile(schema.attack),
    )


def _to_attack_profile(schema: AttackProfileRequestSchema) -> AttackProfile:
    return AttackProfile(
        name=schema.name,
        attack_bonus=AttackBonus(
            components=[
                _to_attack_bonus_component(c) for c in schema.attack_bonus.components
            ]
        ),
        damage=DamageProfile(
            components=[_to_damage_component(c) for c in schema.damage.components]
        ),
        spec=D20TestSpec(
            mode=schema.spec.mode, halfling_luck=schema.spec.halfling_luck
        ),
        crit_min=schema.crit_min,
    )


def _to_attack_bonus_component(
    schema: AttackBonusComponentRequestSchema,
) -> AttackBonusComponent:
    return AttackBonusComponent(
        source=_to_source_ref(schema.source),
        flat=schema.flat,
        pool=_to_pool(schema.pool_label),
    )


def _to_damage_component(schema: DamageComponentRequestSchema) -> DamageComponent:
    return DamageComponent(
        source=_to_source_ref(schema.source),
        flat_bonus=schema.flat_bonus,
        pool=_to_pool(schema.pool_label),
        damage_type=schema.damage_type,
    )


def _to_source_ref(schema: SourceRefRequestSchema) -> SourceRef:
    return SourceRef(
        kind=schema.kind,
        name=schema.name,
        description=schema.description,
        tags=schema.tags,
    )


def _to_pool(label: str | None) -> DicePool | None:
    return DicePool.from_label(label) if label else None
