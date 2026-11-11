from bg3sim.domain.attacks import AttackResult
from bg3sim.domain.defenses import DamageDefenses
from bg3sim.domain.random_source import RandomSource
from bg3sim.domain.saves import SaveBonuses, SaveResult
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
from bg3sim.engine.saves import resolve_save


def resolve_turn(
    rng: RandomSource,
    plan: TurnPlan,
    target_ac: int,
    budget_spec: TurnBudgetSpec = TurnBudgetSpec(),
    defenses: DamageDefenses = DamageDefenses(),
    save_bonuses: SaveBonuses = SaveBonuses(),
) -> TurnResult:
    """
    Resolve one turn of ``plan`` against a target with ``target_ac``,
    ``defenses`` (none by default) and ``save_bonuses`` (+0 by default).

    The plan is validated against the budget first (mandatory steps must fit).
    Steps then run in order: a step whose condition fails for the attacks made
    so far is skipped, an unaffordable conditional step is skipped, and every
    executed step pays its cost once, before its attack rolls resolve (one, or
    ``attack_count``, one after another), or before the target makes its
    saving throw.

    Once-per-turn damage (e.g. Sneak Attack) is added to the first attack that
    hits among the attacks listing it, even within one step's attack rolls,
    and is then spent for the turn. Project rule D6: it is used greedily, never
    held back for a later crit.
    """
    check_turn_inputs(plan, target_ac, budget_spec)
    return resolve_checked_turn(
        rng, plan, target_ac, budget_spec, defenses, save_bonuses
    )


def check_turn_inputs(
    plan: TurnPlan, target_ac: int, budget_spec: TurnBudgetSpec
) -> None:
    """Raise unless ``target_ac`` is positive and ``plan`` fits ``budget_spec``."""
    if target_ac <= 0:
        raise SimulationParameterError('Target AC must be a positive integer')

    validate_turn_plan(plan=plan, budget=budget_spec)


def resolve_checked_turn(
    rng: RandomSource,
    plan: TurnPlan,
    target_ac: int,
    budget_spec: TurnBudgetSpec,
    defenses: DamageDefenses = DamageDefenses(),
    save_bonuses: SaveBonuses = SaveBonuses(),
) -> TurnResult:
    """
    ``resolve_turn`` for inputs that already passed ``check_turn_inputs``, so a
    simulation checks them once instead of once per turn.
    """
    budget = ActionBudget.from_spec(budget_spec)
    attacks: list[AttackResult] = []
    saves: list[SaveResult] = []
    spent_once_per_turn: frozenset[SourceRef] = frozenset()

    for step in plan.steps:
        # Conditions see the attacks and saves made so far this turn.
        if step.is_conditional and not step.satisfied(
            TurnResult(attacks=attacks, saves=saves)
        ):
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
            for _ in range(step.attack_count):
                attack = resolve_attack(
                    rng,
                    profile=step.attack,
                    target_ac=target_ac,
                    spent_once_per_turn=spent_once_per_turn,
                    defenses=defenses,
                )
                if (
                    step.attack.once_per_turn_damage
                    and attack.hit_outcome != HitOutcome.MISS
                ):
                    spent_once_per_turn |= step.attack.once_per_turn_sources
                attacks.append(attack)
        elif step.save is not None:
            saves.append(
                resolve_save(
                    rng,
                    profile=step.save,
                    bonus=save_bonuses.for_ability(step.save.ability),
                    defenses=defenses,
                )
            )

    return TurnResult(attacks=attacks, saves=saves)
