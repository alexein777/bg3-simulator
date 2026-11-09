import pytest

from bg3sim.domain.attacks import AttackResult
from bg3sim.domain.exceptions import InvalidInputError
from bg3sim.domain.predicates import HadCrit
from bg3sim.domain.turns import (
    ActionCost,
    ActionType,
    TurnBudgetSpec,
    TurnPlan,
    TurnResult,
    TurnStep,
)
from bg3sim.domain.types import HitOutcome
from tests.support import attack_profile, attack_result

HIT_FOR_10 = attack_result(10, outcome=HitOutcome.HIT, natural_roll=15)
CRIT_FOR_20 = attack_result(20, outcome=HitOutcome.CRIT, natural_roll=20)
MISS = attack_result(outcome=HitOutcome.MISS, natural_roll=2)


def test_action_cost_amount_must_be_positive() -> None:
    with pytest.raises(InvalidInputError, match='amount must be positive'):
        ActionCost(ActionType.ACTION, amount=0)


def test_turn_step_invalid_free_attack() -> None:
    with pytest.raises(InvalidInputError, match='Attack actions cannot be free'):
        TurnStep(cost=ActionCost(kind=ActionType.FREE), attack=attack_profile())


def test_turn_step_defaults() -> None:
    step = TurnStep()
    assert step.cost == ActionCost(ActionType.ACTION, amount=1)
    assert step.attack is None
    assert step.condition is None
    assert step.name == ''
    assert step.attack_count == 1
    assert step.is_attack is False
    assert step.is_conditional is False


def test_turn_step_can_make_several_attack_rolls_for_one_cost() -> None:
    beams = TurnStep(ActionCost(ActionType.ACTION), attack_profile(), None, 'Beams', 3)

    assert beams.attack_count == 3
    assert beams.cost == ActionCost(ActionType.ACTION)
    assert beams.name == 'Beams'


@pytest.mark.parametrize('count', [0, -1])
def test_turn_step_needs_at_least_one_attack_roll(count: int) -> None:
    with pytest.raises(InvalidInputError, match='attack_count must be at least 1'):
        TurnStep(attack=attack_profile(), attack_count=count)


def test_turn_step_with_several_attack_rolls_needs_an_attack() -> None:
    with pytest.raises(InvalidInputError, match='attack_count above 1 needs an attack'):
        TurnStep(attack_count=2)


def test_turn_step_is_attack_when_attack_present() -> None:
    assert TurnStep(attack=attack_profile()).is_attack is True


def test_turn_step_is_conditional_when_condition_present() -> None:
    assert TurnStep(condition=HadCrit()).is_conditional is True


def test_turn_step_rejects_condition_without_satisfied_method() -> None:
    match = (
        r'Condition must have a satisfied\(\) method that takes a TurnResult '
        r'parameter and returns a boolean'
    )
    with pytest.raises(InvalidInputError, match=match):
        TurnStep(condition=object())  # type: ignore[arg-type]


def test_turn_step_without_condition_is_always_satisfied() -> None:
    assert TurnStep().satisfied(TurnResult()) is True


def test_turn_step_satisfied_follows_condition() -> None:
    step = TurnStep(condition=HadCrit())

    assert step.satisfied(TurnResult(attacks=[HIT_FOR_10])) is False
    assert step.satisfied(TurnResult(attacks=[CRIT_FOR_20])) is True


def test_turn_plan_requires_steps_and_stores_a_tuple() -> None:
    with pytest.raises(
        InvalidInputError, match='TurnPlan must contain a non-empty sequence of steps'
    ):
        TurnPlan(steps=[])

    step = TurnStep()
    assert TurnPlan(steps=[step]).steps == (step,)


def test_turn_result_total_damage_is_zero_for_no_attacks() -> None:
    assert TurnResult().total_damage == 0


def test_turn_result_total_damage_sums_all_attacks() -> None:
    assert TurnResult(attacks=[HIT_FOR_10, MISS, CRIT_FOR_20]).total_damage == 30


def test_turn_result_last_attack() -> None:
    assert TurnResult().last_attack is None
    assert TurnResult(attacks=[HIT_FOR_10, CRIT_FOR_20]).last_attack == CRIT_FOR_20


@pytest.mark.parametrize(
    ('attacks', 'had_hit', 'had_crit'),
    [
        ([], False, False),
        ([MISS, MISS], False, False),
        ([MISS, HIT_FOR_10], True, False),
        ([MISS, CRIT_FOR_20], True, True),
        ([HIT_FOR_10, CRIT_FOR_20], True, True),
    ],
)
def test_turn_result_hit_and_crit_flags(
    attacks: list[AttackResult], had_hit: bool, had_crit: bool
) -> None:
    turn = TurnResult(attacks=attacks)

    assert turn.had_hit is had_hit
    assert turn.had_crit is had_crit


def test_turn_budget_spec_rejects_negative_resources() -> None:
    with pytest.raises(InvalidInputError, match='Number of actions cannot be negative'):
        TurnBudgetSpec(actions=-1)

    with pytest.raises(
        InvalidInputError, match='Number of bonus actions cannot be negative'
    ):
        TurnBudgetSpec(bonus_actions=-1)
