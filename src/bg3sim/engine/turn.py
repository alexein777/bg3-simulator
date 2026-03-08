from bg3sim.domain.turns import TurnBudgetSpec, TurnPlan, TurnResult
from bg3sim.domain.validation import validate_turn_plan
from bg3sim.engine.action_economy import ActionBudget
from bg3sim.engine.attack import resolve_attack
from bg3sim.engine.context import TurnContext
from bg3sim.engine.rng import RNG


def resolve_turn(
    rng: RNG,
    plan: TurnPlan,
    target_ac: int,
    budget_spec: TurnBudgetSpec = TurnBudgetSpec(),
) -> TurnResult:
    """
    Resolve a turn based on the given plan and budget.
    For each action and bonus action, resolve the attack and collect results.
    If budget is not sufficient to support turn plan, fail early.
    """
    if target_ac <= 0:
        raise ValueError('Target AC must be a positive integer')

    validate_turn_plan(plan=plan, budget=budget_spec)
    budget = ActionBudget.from_spec(budget_spec)

    attacks = []
    ctx = TurnContext(attacks=attacks)
    for step in plan.steps:
        if not budget.can_pay(step.cost):
            raise RuntimeError(
                'Unexpected error during turn resolution: '
                'insufficient budget to pay for turn step'
            )

        budget = budget.pay(step.cost)

        if step.is_attack:
            attack = resolve_attack(rng, profile=step.attack, target_ac=target_ac)
            attacks.append(attack)
            ctx = TurnContext(attacks=attacks)

    return TurnResult(attacks=attacks)
