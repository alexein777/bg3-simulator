import pytest

from bg3sim.domain.exceptions import TurnPlanValidationError
from bg3sim.domain.predicates import HadHit
from bg3sim.domain.turns import (
    ActionCost,
    ActionType,
    TurnBudgetSpec,
    TurnPlan,
    TurnStep,
)
from bg3sim.domain.validation import required_budget, validate_turn_plan
from tests.support import attack_profile


def test_required_budget_sums_ok() -> None:
    plan1 = TurnPlan(
        steps=[
            TurnStep(ActionCost(ActionType.ACTION, 1)),
            TurnStep(ActionCost(ActionType.ACTION, 1)),
            TurnStep(ActionCost(ActionType.BONUS_ACTION, 1)),
        ]
    )
    plan2 = TurnPlan(
        steps=[
            TurnStep(ActionCost(ActionType.ACTION, 1)),
            TurnStep(ActionCost(ActionType.BONUS_ACTION, 1)),
            TurnStep(ActionCost(ActionType.BONUS_ACTION, 1)),
        ]
    )
    plan3 = TurnPlan(
        steps=[
            TurnStep(ActionCost(ActionType.ACTION, 1)),
            TurnStep(ActionCost(ActionType.ACTION, 1)),
            TurnStep(ActionCost(ActionType.ACTION, 1)),
            TurnStep(ActionCost(ActionType.BONUS_ACTION, 1)),
            TurnStep(ActionCost(ActionType.BONUS_ACTION, 1)),
            TurnStep(ActionCost(ActionType.BONUS_ACTION, 1)),
        ]
    )
    plan4 = TurnPlan(
        steps=[
            TurnStep(ActionCost(ActionType.FREE, 1)),
            TurnStep(ActionCost(ActionType.FREE, 1)),
            TurnStep(ActionCost(ActionType.FREE, 1)),
        ]
    )

    actions1, bonus1 = required_budget(plan1)
    actions2, bonus2 = required_budget(plan2)
    actions3, bonus3 = required_budget(plan3)
    actions4, bonus4 = required_budget(plan4)

    assert actions1 == 2
    assert bonus1 == 1
    assert actions2 == 1
    assert bonus2 == 2
    assert actions3 == 3
    assert bonus3 == 3
    assert actions4 == 0
    assert bonus4 == 0


def test_required_budget_does_not_count_conditional_steps() -> None:
    condition = HadHit()
    plan = TurnPlan(
        steps=[
            TurnStep(ActionCost(ActionType.ACTION, 1)),
            TurnStep(
                ActionCost(ActionType.ACTION, 1),
                condition=condition,
            ),
            TurnStep(ActionCost(ActionType.BONUS_ACTION, 1)),
            TurnStep(
                ActionCost(ActionType.BONUS_ACTION, 1),
                condition=condition,
            ),
        ]
    )

    actions, bonus = required_budget(plan)

    assert actions == 1
    assert bonus == 1


def test_a_step_with_several_attack_rolls_costs_its_cost_once() -> None:
    plan = TurnPlan(
        steps=[
            TurnStep(ActionCost(ActionType.ACTION), attack_profile(), attack_count=3),
            TurnStep(ActionCost(ActionType.BONUS_ACTION), attack_profile()),
        ]
    )

    assert required_budget(plan) == (1, 1)
    validate_turn_plan(plan, TurnBudgetSpec(actions=1, bonus_actions=1))


def test_validate_turn_plan_ok_default_budget() -> None:
    plan = TurnPlan(
        steps=[
            TurnStep(ActionCost(kind=ActionType.ACTION, amount=1)),
            TurnStep(ActionCost(kind=ActionType.BONUS_ACTION, amount=1)),
        ]
    )
    budget = TurnBudgetSpec(actions=1, bonus_actions=1)
    validate_turn_plan(plan=plan, budget=budget)


def test_validate_turn_plan_fails_on_actions() -> None:
    plan = TurnPlan(
        steps=[
            TurnStep(ActionCost(kind=ActionType.ACTION, amount=1)),
            TurnStep(ActionCost(kind=ActionType.ACTION, amount=1)),
            TurnStep(ActionCost(kind=ActionType.BONUS_ACTION, amount=1)),
        ]
    )
    budget = TurnBudgetSpec(actions=1, bonus_actions=1)

    with pytest.raises(
        TurnPlanValidationError, match=r'TurnPlan requires 2 actions but budget has 1'
    ):
        validate_turn_plan(plan=plan, budget=budget)


def test_validate_turn_plan_fails_on_bonus_actions() -> None:
    plan = TurnPlan(
        steps=[
            TurnStep(ActionCost(kind=ActionType.ACTION, amount=1)),
            TurnStep(ActionCost(kind=ActionType.BONUS_ACTION, amount=1)),
            TurnStep(ActionCost(kind=ActionType.BONUS_ACTION, amount=1)),
        ]
    )
    budget = TurnBudgetSpec(actions=1, bonus_actions=1)

    with pytest.raises(
        TurnPlanValidationError,
        match=r'TurnPlan requires 2 bonus actions but budget has 1',
    ):
        validate_turn_plan(plan=plan, budget=budget)


def test_validate_turn_plan_thief_budget_allows_two_bonus_actions() -> None:
    plan = TurnPlan(
        steps=(
            TurnStep(cost=ActionCost(ActionType.ACTION, 1)),
            TurnStep(cost=ActionCost(ActionType.BONUS_ACTION, 1)),
            TurnStep(cost=ActionCost(ActionType.BONUS_ACTION, 1)),
        )
    )
    validate_turn_plan(plan, TurnBudgetSpec(actions=1, bonus_actions=2))
