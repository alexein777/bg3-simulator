import pytest

from bg3sim.domain.turns import ActionCost, ActionType, TurnBudgetSpec
from bg3sim.engine.action_economy import ActionBudget
from bg3sim.engine.exceptions import EngineInvariantError, EngineValidationError

ACTION = ActionCost(kind=ActionType.ACTION, amount=1)
TWO_BONUS_ACTIONS = ActionCost(kind=ActionType.BONUS_ACTION, amount=2)
FREE = ActionCost(kind=ActionType.FREE, amount=1000)


def test_action_budget_rejects_negative_resources() -> None:
    with pytest.raises(
        EngineValidationError, match='Remaining number of actions cannot be negative'
    ):
        ActionBudget(actions_left=-1, bonus_actions_left=5)

    with pytest.raises(
        EngineValidationError,
        match='Remaining number of bonus actions cannot be negative',
    ):
        ActionBudget(actions_left=5, bonus_actions_left=-1)


def test_action_budget_from_spec() -> None:
    budget = ActionBudget.from_spec(TurnBudgetSpec(actions=2, bonus_actions=1))

    assert budget == ActionBudget(actions_left=2, bonus_actions_left=1)


def test_action_budget_can_pay_when_sufficient() -> None:
    budget = ActionBudget(actions_left=1, bonus_actions_left=2)

    assert budget.can_pay(ACTION)
    assert budget.can_pay(TWO_BONUS_ACTIONS)
    assert budget.can_pay(FREE)


def test_action_budget_cannot_pay_when_insufficient() -> None:
    budget = ActionBudget(actions_left=0, bonus_actions_left=1)

    assert budget.can_pay(ACTION) is False
    assert budget.can_pay(TWO_BONUS_ACTIONS) is False
    assert budget.can_pay(FREE)


def test_action_budget_pay_returns_reduced_budget() -> None:
    budget = ActionBudget(actions_left=3, bonus_actions_left=2)

    paid = budget.pay(ACTION).pay(ACTION).pay(TWO_BONUS_ACTIONS)

    assert paid == ActionBudget(actions_left=1, bonus_actions_left=0)
    assert budget == ActionBudget(actions_left=3, bonus_actions_left=2)


def test_action_budget_free_costs_nothing() -> None:
    budget = ActionBudget(actions_left=1, bonus_actions_left=1)

    assert budget.pay(FREE) == budget


def test_action_budget_pay_rejects_unaffordable_cost() -> None:
    budget = ActionBudget(actions_left=0, bonus_actions_left=1)

    with pytest.raises(EngineInvariantError, match='Cannot pay 1 action'):
        budget.pay(ACTION)

    with pytest.raises(EngineInvariantError, match='Cannot pay 2 bonus_action'):
        budget.pay(TWO_BONUS_ACTIONS)
