from collections import Counter

from bg3sim.domain.exceptions import TurnPlanValidationError
from bg3sim.domain.turns import ActionType, TurnBudgetSpec, TurnPlan


def required_budget(plan: TurnPlan) -> tuple[int, int]:
    """
    Returns (actions_required, bonus_actions_required) for the mandatory
    (unconditional) steps in the plan.

    FREE steps cost nothing.
    Conditional steps are optional and therefore are NOT counted here.
    """
    actions = 0
    bonus_actions = 0

    for step in plan.steps:
        if step.is_conditional:
            continue

        if step.cost.kind == ActionType.ACTION:
            actions += step.cost.amount
        elif step.cost.kind == ActionType.BONUS_ACTION:
            bonus_actions += step.cost.amount
        elif step.cost.kind == ActionType.FREE:
            continue
        else:
            raise TurnPlanValidationError(f'Unknown ActionType: {step.cost.kind}')

    return actions, bonus_actions


def validate_turn_plan(plan: TurnPlan, budget: TurnBudgetSpec) -> None:
    req_actions, req_bonus_actions = required_budget(plan)
    if req_actions > budget.actions:
        raise TurnPlanValidationError(
            f'TurnPlan requires {req_actions} actions but budget has {budget.actions}'
        )
    if req_bonus_actions > budget.bonus_actions:
        raise TurnPlanValidationError(
            f'TurnPlan requires {req_bonus_actions} bonus actions but '
            f'budget has {budget.bonus_actions}'
        )
