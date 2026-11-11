"""Translate validated request schemas into domain objects.

Domain constructors enforce cross-field rules and raise InvalidInputError,
which the API maps to 422.
"""

from collections.abc import Collection

from bg3sim.api.schemas.simulation import (
    AttackBonusComponentRequestSchema,
    AttackProfileRequestSchema,
    DamageComponentRequestSchema,
    DamageDiceModifier,
    DamageProfileRequestSchema,
    SaveProfileRequestSchema,
    SourceRefRequestSchema,
    TargetDefensesRequestSchema,
    TargetSavesRequestSchema,
    TurnBudgetSpecRequestSchema,
    TurnPlanRequestSchema,
    TurnStepRequestSchema,
)
from bg3sim.domain.attacks import AttackBonus, AttackBonusComponent, AttackProfile
from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.damages import DamageComponent, DamageProfile
from bg3sim.domain.defenses import DamageDefenses
from bg3sim.domain.dice import AppliedPoolModifier, DicePool
from bg3sim.domain.saves import SaveBonuses, SaveProfile
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.turns import ActionCost, TurnBudgetSpec, TurnPlan, TurnStep
from bg3sim.engine.dice_modifiers import RerollOnceIfIn, RollEachDieTwiceKeepHigher

_DICE_MODIFIERS: dict[DamageDiceModifier, AppliedPoolModifier] = {
    DamageDiceModifier.GREAT_WEAPON_FIGHTING: AppliedPoolModifier(
        source=SourceRef(kind=SourceKind.CLASS_FEATURE, name='Great Weapon Fighting'),
        modifier=RerollOnceIfIn(values={1, 2}),
    ),
    DamageDiceModifier.SAVAGE_ATTACKER: AppliedPoolModifier(
        source=SourceRef(kind=SourceKind.FEAT, name='Savage Attacker'),
        modifier=RollEachDieTwiceKeepHigher(),
    ),
}


def to_turn_plan(schema: TurnPlanRequestSchema) -> TurnPlan:
    return TurnPlan(steps=[_to_turn_step(step) for step in schema.steps])


def to_budget_spec(schema: TurnBudgetSpecRequestSchema) -> TurnBudgetSpec:
    return TurnBudgetSpec(actions=schema.actions, bonus_actions=schema.bonus_actions)


def to_damage_defenses(schema: TargetDefensesRequestSchema | None) -> DamageDefenses:
    """The target's defenses; none when the request has none."""
    if schema is None:
        return DamageDefenses()

    return DamageDefenses(
        resistances=schema.resistances,
        vulnerabilities=schema.vulnerabilities,
        immunities=schema.immunities,
    )


def to_save_bonuses(schema: TargetSavesRequestSchema | None) -> SaveBonuses:
    """The target's save bonuses; +0 to each when the request has none."""
    if schema is None:
        return SaveBonuses()

    return SaveBonuses(**schema.model_dump())


def _to_turn_step(schema: TurnStepRequestSchema) -> TurnStep:
    return TurnStep(
        name=schema.name,
        cost=ActionCost(kind=schema.cost.kind, amount=schema.cost.amount),
        attack=_to_attack_profile(schema.attack) if schema.attack else None,
        attack_count=schema.attack_count,
        save=_to_save_profile(schema.save) if schema.save else None,
    )


def _to_save_profile(schema: SaveProfileRequestSchema) -> SaveProfile:
    return SaveProfile(
        name=schema.name,
        dc=schema.dc,
        ability=schema.ability,
        damage=_to_damage_profile(schema.damage),
        on_success=schema.on_success,
        spec=D20TestSpec(
            mode=schema.spec.mode, halfling_luck=schema.spec.halfling_luck
        ),
    )


def _to_attack_profile(schema: AttackProfileRequestSchema) -> AttackProfile:
    return AttackProfile(
        name=schema.name,
        attack_bonus=AttackBonus(
            components=[
                _to_attack_bonus_component(c) for c in schema.attack_bonus.components
            ]
        ),
        damage=_to_damage_profile(schema.damage),
        spec=D20TestSpec(
            mode=schema.spec.mode, halfling_luck=schema.spec.halfling_luck
        ),
        crit_min=schema.crit_min,
        once_per_turn_damage=[
            _to_damage_component(c) for c in schema.once_per_turn_damage
        ],
    )


def _to_damage_profile(schema: DamageProfileRequestSchema) -> DamageProfile:
    return DamageProfile(
        components=[_to_damage_component(c) for c in schema.components]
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
        applied_modifiers=_to_dice_modifiers(schema.dice_modifiers),
    )


def _to_dice_modifiers(
    requested: Collection[DamageDiceModifier],
) -> tuple[AppliedPoolModifier, ...]:
    # BG3 order, not request order: GWF rerolls before Savage Attacker.
    return tuple(_DICE_MODIFIERS[m] for m in DamageDiceModifier if m in requested)


def _to_source_ref(schema: SourceRefRequestSchema) -> SourceRef:
    return SourceRef(
        kind=schema.kind,
        name=schema.name,
        description=schema.description,
        tags=schema.tags,
    )


def _to_pool(label: str | None) -> DicePool | None:
    return DicePool.from_label(label) if label else None
