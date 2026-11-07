from bg3sim.domain.turns import ActionType, TurnBudgetSpec
from bg3sim.domain.types import DamageType
from bg3sim.domain.validation import validate_turn_plan
from bg3sim.scenarios.presets import default_turn_plan


def test_default_turn_plan_is_one_rapier_attack_with_the_action() -> None:
    plan = default_turn_plan()

    (step,) = plan.steps
    assert step.cost.kind == ActionType.ACTION
    assert step.attack is not None
    assert step.attack.attack_bonus.components[0].flat == 8
    (damage,) = step.attack.damage.components
    assert damage.pool is not None and damage.pool.label == '1d8'
    assert (damage.flat_bonus, damage.damage_type) == (4, DamageType.PIERCING)
    validate_turn_plan(plan, TurnBudgetSpec())
