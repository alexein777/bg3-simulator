from bg3sim.domain.turns import TurnBudgetSpec, TurnPlan, TurnResult
from bg3sim.domain.validation import validate_turn_plan
from bg3sim.engine.action_economy import ActionBudget
from bg3sim.engine.attack import resolve_attack
from bg3sim.engine.exceptions import (
    SimulationParameterError,
    TurnResolutionInvariantError,
)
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
        raise SimulationParameterError('Target AC must be a positive integer')

    validate_turn_plan(plan=plan, budget=budget_spec)

    budget = ActionBudget.from_spec(budget_spec)
    attacks = []
    turn = TurnResult(attacks=())

    for step in plan.steps:
        # Skip steps whose conditions aren't satisfied by the current turn result
        if not step.satisfied(turn):
            continue

        if not budget.can_pay(step.cost):
            if step.is_conditional:
                # If we can't pay for a conditional step, we can just skip it
                continue

            # If we can't pay for a non-conditional step, that's an error in the
            # turn plan or budget spec (shouldn't happen because we validate turn plan
            # against buddget spec beforehand)
            raise TurnResolutionInvariantError(
                'Unexpected error during turn resolution: '
                'insufficient budget to pay for turn step'
            )

        # Pay for the step before executing it
        budget = budget.pay(step.cost)

        if step.is_attack:
            attack = resolve_attack(rng, profile=step.attack, target_ac=target_ac)
            attacks.append(attack)
            turn = TurnResult(attacks=tuple(attacks))

    return TurnResult(attacks=attacks)
