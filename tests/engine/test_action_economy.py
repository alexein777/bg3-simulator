import pytest

from bg3sim.domain.turns import ActionCost, ActionType, TurnBudgetSpec
from bg3sim.engine.action_economy import ActionBudget
from bg3sim.engine.exceptions import EngineValidationError


def test_action_budget_invalid_negative_actions_or_bonus_actions_left() -> None:
    with pytest.raises(
        EngineValidationError, match='Remaining number of actions cannot be negative'
    ):
        ActionBudget(actions_left=-1, bonus_actions_left=5)

    with pytest.raises(
        EngineValidationError, match='Remaining number of bonus actions cannot be negative'
    ):
        ActionBudget(actions_left=5, bonus_actions_left=-1)


def test_action_budget_from_spec() -> None:
    budget_spec = TurnBudgetSpec(actions=2, bonus_actions=1)
    budget = ActionBudget.from_spec(budget_spec)

    assert budget.actions_left == budget_spec.actions
    assert budget.bonus_actions_left == budget_spec.bonus_actions


def test_action_budget_can_pay_sufficient() -> None:
    cost1 = ActionCost(kind=ActionType.ACTION, amount=1)
    cost2 = ActionCost(kind=ActionType.BONUS_ACTION, amount=2)
    cost3 = ActionCost(kind=ActionType.FREE, amount=1000)

    budget = ActionBudget(actions_left=1, bonus_actions_left=2)

    assert budget.can_pay(cost1)
    assert budget.can_pay(cost2)
    assert budget.can_pay(cost3)


def test_action_budget_can_pay_insuficcient() -> None:
    cost1 = ActionCost(kind=ActionType.ACTION, amount=1)
    cost2 = ActionCost(kind=ActionType.BONUS_ACTION, amount=2)
    cost3 = ActionCost(kind=ActionType.FREE, amount=1000)

    budget = ActionBudget(actions_left=0, bonus_actions_left=0)

    assert budget.can_pay(cost1) is False
    assert budget.can_pay(cost2) is False
    assert budget.can_pay(cost3)


def test_action_budget_pay_consumes_actions_and_bonus_actions() -> None:
    cost1 = ActionCost(kind=ActionType.ACTION, amount=1)
    cost2 = ActionCost(kind=ActionType.ACTION, amount=1)
    cost3 = ActionCost(kind=ActionType.BONUS_ACTION, amount=1)
    cost4 = ActionCost(kind=ActionType.BONUS_ACTION, amount=1)

    budget = ActionBudget(actions_left=3, bonus_actions_left=2)

    budget = budget.pay(cost1)
    budget = budget.pay(cost2)
    budget = budget.pay(cost3)
    budget = budget.pay(cost4)

    assert budget.actions_left == 1
    assert budget.bonus_actions_left == 0


def test_action_budhet_does_not_consume_free_actions() -> None:
    budget = ActionBudget(actions_left=1, bonus_actions_left=1)
    budget = budget.pay(ActionCost(kind=ActionType.FREE, amount=1))

    assert budget.actions_left == 1
    assert budget.bonus_actions_left == 1
