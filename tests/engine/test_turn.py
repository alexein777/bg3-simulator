"""Turn orchestration: conditions, budget, and step order.

Attack resolution is replaced with canned results so these tests exercise only
the turn logic; attack rules are covered in test_attack/test_resolution.
"""

import pytest
from pytest_mock import MockerFixture

from bg3sim.domain.exceptions import TurnPlanValidationError
from bg3sim.domain.predicates import And, HadCrit, HadHit, LastAttackWasCrit
from bg3sim.domain.turns import (
    ActionCost,
    ActionType,
    TurnBudgetSpec,
    TurnPlan,
    TurnStep,
)
from bg3sim.domain.types import HitOutcome
from bg3sim.engine.exceptions import (
    SimulationParameterError,
    TurnResolutionInvariantError,
)
from bg3sim.engine.turn import resolve_turn
from tests.support import ScriptedRandom, attack_profile, attack_result

ATTACK = attack_profile()
HIT = attack_result(10, outcome=HitOutcome.HIT, natural_roll=15)
CRIT = attack_result(20, outcome=HitOutcome.CRIT, natural_roll=20)

ACTION = ActionCost(ActionType.ACTION)
BONUS_ACTION = ActionCost(ActionType.BONUS_ACTION)


def _patch_attacks(mocker: MockerFixture, *results: object) -> None:
    mocker.patch('bg3sim.engine.turn.resolve_attack', side_effect=list(results))


def test_resolve_turn_rejects_non_positive_target_ac() -> None:
    plan = TurnPlan(steps=[TurnStep()])
    with pytest.raises(
        SimulationParameterError, match='Target AC must be a positive integer'
    ):
        resolve_turn(ScriptedRandom([]), plan=plan, target_ac=0)


def test_resolve_turn_rejects_plan_exceeding_budget() -> None:
    plan = TurnPlan(steps=[TurnStep(cost=ACTION), TurnStep(cost=ACTION)])

    with pytest.raises(
        TurnPlanValidationError, match='TurnPlan requires 2 actions but budget has 1'
    ):
        resolve_turn(ScriptedRandom([]), plan=plan, target_ac=10)


def test_resolve_turn_guards_against_unpayable_mandatory_step(
    mocker: MockerFixture,
) -> None:
    # Validation normally makes this unreachable; bypass it to check the guard.
    mocker.patch('bg3sim.engine.turn.validate_turn_plan')
    plan = TurnPlan(steps=[TurnStep(cost=ACTION), TurnStep(cost=ACTION)])

    with pytest.raises(
        TurnResolutionInvariantError, match='insufficient budget to pay for turn step'
    ):
        resolve_turn(ScriptedRandom([]), plan=plan, target_ac=10)


def test_resolve_turn_executes_unconditional_steps_in_order(
    mocker: MockerFixture,
) -> None:
    _patch_attacks(mocker, HIT, CRIT, HIT)
    plan = TurnPlan(
        steps=[
            TurnStep(cost=ACTION, attack=ATTACK),
            TurnStep(cost=ACTION, attack=ATTACK),
            TurnStep(cost=BONUS_ACTION, attack=ATTACK),
        ]
    )

    res = resolve_turn(
        ScriptedRandom([]),
        plan=plan,
        target_ac=10,
        budget_spec=TurnBudgetSpec(actions=2, bonus_actions=1),
    )

    assert res.attacks == (HIT, CRIT, HIT)


def test_resolve_turn_skips_conditional_step_when_condition_false(
    mocker: MockerFixture,
) -> None:
    _patch_attacks(mocker, HIT)
    plan = TurnPlan(
        steps=[
            TurnStep(cost=ACTION, attack=ATTACK),
            TurnStep(cost=BONUS_ACTION, attack=ATTACK, condition=HadCrit()),
        ]
    )

    res = resolve_turn(ScriptedRandom([]), plan=plan, target_ac=10)

    assert res.attacks == (HIT,)


def test_resolve_turn_executes_conditional_step_when_condition_true(
    mocker: MockerFixture,
) -> None:
    _patch_attacks(mocker, CRIT, HIT)
    plan = TurnPlan(
        steps=[
            TurnStep(cost=ACTION, attack=ATTACK),
            TurnStep(cost=BONUS_ACTION, attack=ATTACK, condition=HadCrit()),
        ]
    )

    res = resolve_turn(ScriptedRandom([]), plan=plan, target_ac=10)

    assert res.attacks == (CRIT, HIT)


def test_resolve_turn_skips_conditional_step_once_budget_is_spent(
    mocker: MockerFixture,
) -> None:
    _patch_attacks(mocker, CRIT)
    plan = TurnPlan(
        steps=[
            TurnStep(cost=BONUS_ACTION, name='Drink potion'),
            TurnStep(cost=ACTION, attack=ATTACK),
            TurnStep(cost=BONUS_ACTION, attack=ATTACK, condition=HadCrit()),
        ]
    )

    res = resolve_turn(ScriptedRandom([]), plan=plan, target_ac=10)

    assert res.attacks == (CRIT,)


def test_resolve_turn_executes_all_conditionals_when_met_and_affordable(
    mocker: MockerFixture,
) -> None:
    _patch_attacks(mocker, CRIT, CRIT, CRIT, CRIT)
    plan = TurnPlan(
        steps=[
            TurnStep(cost=ACTION, attack=ATTACK),
            TurnStep(cost=ACTION, attack=ATTACK, condition=HadHit()),
            TurnStep(
                cost=BONUS_ACTION,
                attack=ATTACK,
                condition=And(predicates=[HadHit(), HadCrit()]),
            ),
            TurnStep(cost=BONUS_ACTION, attack=ATTACK, condition=LastAttackWasCrit()),
        ]
    )

    res = resolve_turn(
        ScriptedRandom([]),
        plan=plan,
        target_ac=10,
        budget_spec=TurnBudgetSpec(actions=2, bonus_actions=2),
    )

    assert len(res.attacks) == 4


def test_resolve_turn_allows_optional_step_beyond_budget(
    mocker: MockerFixture,
) -> None:
    _patch_attacks(mocker, CRIT)
    plan = TurnPlan(
        steps=[
            TurnStep(cost=ACTION, attack=ATTACK),
            TurnStep(cost=BONUS_ACTION, attack=ATTACK, condition=HadCrit()),
        ]
    )

    # No bonus action at all: the conditional step is optional, so the plan is valid.
    res = resolve_turn(
        ScriptedRandom([]),
        plan=plan,
        target_ac=10,
        budget_spec=TurnBudgetSpec(actions=1, bonus_actions=0),
    )

    assert res.attacks == (CRIT,)


def test_resolve_turn_with_real_attacks_consumes_dice_in_step_order() -> None:
    plan = TurnPlan(
        steps=[
            TurnStep(cost=ACTION, attack=attack_profile(bonus=5, pool='1d6', flat=2)),
            TurnStep(
                cost=BONUS_ACTION,
                attack=attack_profile(bonus=5, pool='1d4', flat=0),
                condition=HadHit(),
            ),
        ]
    )
    # Action: d20=12 (hit vs AC 15), d6=3. Bonus action: d20=1 (miss).
    rng = ScriptedRandom([12, 3, 1])

    res = resolve_turn(rng, plan=plan, target_ac=15)

    assert [a.hit_outcome for a in res.attacks] == [HitOutcome.HIT, HitOutcome.MISS]
    assert res.total_damage == 5
    assert rng.remaining == 0
