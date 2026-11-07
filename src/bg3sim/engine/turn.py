from bg3sim.domain.random_source import RandomSource
from bg3sim.domain.sources import SourceRef
from bg3sim.domain.turns import TurnBudgetSpec, TurnPlan, TurnResult
from bg3sim.domain.types import HitOutcome
from bg3sim.domain.validation import validate_turn_plan
from bg3sim.engine.action_economy import ActionBudget
from bg3sim.engine.attack import resolve_attack
from bg3sim.engine.exceptions import (
    SimulationParameterError,
    TurnResolutionInvariantError,
)


def resolve_turn(
    rng: RandomSource,
    plan: TurnPlan,
    target_ac: int,
    budget_spec: TurnBudgetSpec = TurnBudgetSpec(),
) -> TurnResult:
    """
    Resolve one turn of ``plan`` against ``target_ac``.

    The plan is validated against the budget first (mandatory steps must fit).
    Steps then run in order: a step whose condition fails for the attacks made
    so far is skipped, an unaffordable conditional step is skipped, and every
    executed step pays its cost before its attack resolves.

    Once-per-turn damage (e.g. Sneak Attack) is added to the first attack that
    hits among the attacks listing it, and is then spent for the turn. Project
    rule D6: it is used greedily, never held back for a later crit.
    """
    if target_ac <= 0:
        raise SimulationParameterError('Target AC must be a positive integer')

    validate_turn_plan(plan=plan, budget=budget_spec)

    budget = ActionBudget.from_spec(budget_spec)
    turn = TurnResult()
    spent_once_per_turn: frozenset[SourceRef] = frozenset()

    for step in plan.steps:
        if not step.satisfied(turn):
            continue

        if not budget.can_pay(step.cost):
            if step.is_conditional:
                continue

            # Unreachable for validated plans: mandatory steps fit the budget.
            raise TurnResolutionInvariantError(
                'Unexpected error during turn resolution: '
                'insufficient budget to pay for turn step'
            )

        budget = budget.pay(step.cost)

        if step.attack is not None:
            attack = resolve_attack(
                rng,
                profile=step.attack,
                target_ac=target_ac,
                spent_once_per_turn=spent_once_per_turn,
            )
            if attack.hit_outcome != HitOutcome.MISS:
                spent_once_per_turn |= step.attack.once_per_turn_sources
            turn = TurnResult(attacks=(*turn.attacks, attack))

    return turn
