import pytest

from bg3sim.domain.attacks import (
    AttackBonus,
    AttackBonusRollResult,
    AttackProfile,
    AttackResult,
    AttackRollResult,
)
from bg3sim.domain.damages import DamageContribution, DamageProfile, DamageResult
from bg3sim.domain.exceptions import InvalidInputError
from bg3sim.domain.predicates import HadCrit
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.turns import (
    ActionCost,
    ActionType,
    TurnBudgetSpec,
    TurnPlan,
    TurnResult,
    TurnStep,
)
from bg3sim.domain.types import HitOutcome


def _make_attack_result(hit_outcome: HitOutcome) -> AttackResult:
    return AttackResult(
        attack_roll_result=AttackRollResult(
            natural_roll=10,
            bonus_result=AttackBonusRollResult(
                total=5,
                contributions=(),
            ),
            hit_outcome=hit_outcome,
        ),
        damage_result=DamageResult(
            total=0,
            contributions=(),
        ),
    )


@pytest.fixture
# use the pytest-mock plugin (``mocker`` fixture) so we can avoid constructing the
# full ``AttackBonus`` and ``DamageProfile`` objects which have non-trivial
# validation and behaviour.  ``AttackProfile`` is just a frozen dataclass that
# stores whatever you give it, so a simple mock is sufficient for these tests.
def attack_profile(mocker) -> AttackProfile:
    fake_bonus = mocker.Mock(spec=AttackBonus)
    fake_damage = mocker.Mock(spec=DamageProfile)
    return AttackProfile(
        name="Test profile",
        attack_bonus=fake_bonus,
        damage=fake_damage,
    )


@pytest.fixture
def attack_res1() -> AttackResult:
    return AttackResult(
        damage_result=DamageResult(
            total=10,
            contributions=[
                DamageContribution(
                    source=SourceRef(kind=SourceKind.WEAPON, name='test_weapon'),
                    damage_type='slashing',
                    amount=10,
                )
            ],
        ),
        attack_roll_result=AttackRollResult(
            natural_roll=15,
            bonus_result=AttackBonusRollResult(total=5, contributions=[]),
            hit_outcome=HitOutcome.HIT,
        ),
    )


@pytest.fixture
def attack_res2() -> AttackResult:
    return AttackResult(
        damage_result=DamageResult(
            total=20,
            contributions=[
                DamageContribution(
                    source=SourceRef(kind=SourceKind.SPELL, name='test_spell'),
                    damage_type='fire',
                    amount=20,
                )
            ],
        ),
        attack_roll_result=AttackRollResult(
            natural_roll=18,
            bonus_result=AttackBonusRollResult(total=7, contributions=[]),
            hit_outcome=HitOutcome.CRIT,
        ),
    )


def test_turn_step_invalid_free_attack(attack_profile) -> None:
    with pytest.raises(InvalidInputError, match='Attack actions cannot be free'):
        TurnStep(cost=ActionCost(kind=ActionType.FREE), attack=attack_profile)


def test_turn_step_defaults() -> None:
    step = TurnStep()
    assert step.cost.kind == ActionType.ACTION
    assert step.cost.amount == 1
    assert step.attack is None
    assert step.name == ''


def test_turn_step_is_attack_present(attack_profile) -> None:
    step = TurnStep(attack=attack_profile)
    assert step.is_attack


def test_turn_step_is_conditional_false_by_default() -> None:
    step = TurnStep()
    assert step.is_conditional is False


def test_turn_step_is_conditional_true_when_condition_present() -> None:
    step = TurnStep(condition=HadCrit())
    assert step.is_conditional is True


def test_turn_step_condition_is_not_predicate() -> None:
    match = (
        r'Condition must have a satisfied\(\) method that takes a TurnResult '
        r'parameter and returns a boolean'
    )
    with pytest.raises(InvalidInputError, match=match):
        TurnStep(condition=object())


def test_turn_step_satisfied_returns_true_when_no_condition() -> None:
    step = TurnStep()
    turn = TurnResult(attacks=())
    assert step.satisfied(turn) is True


def test_turn_step_satisfied_false_when_condition_not_met(attack_res1) -> None:
    step = TurnStep(condition=HadCrit())
    turn = TurnResult(attacks=(attack_res1,))  # HIT, not CRIT
    assert step.satisfied(turn) is False


def test_turn_step_satisfied_true_when_condition_met(attack_res2) -> None:
    step = TurnStep(condition=HadCrit())
    turn = TurnResult(attacks=(attack_res2,))  # CRIT
    assert step.satisfied(turn) is True


def test_turn_plan_invalid_empty_steps() -> None:
    with pytest.raises(
        InvalidInputError, match='TurnPlan must contain a non-empty sequence of steps'
    ):
        TurnPlan(steps=[])


def test_turn_result_total_damage_is_zero_for_no_attacks() -> None:
    result = TurnResult(attacks=())
    assert result.total_damage == 0


def test_turn_result_total_damage_sums_all_attacks(attack_res1, attack_res2) -> None:
    res = TurnResult(attacks=(attack_res1, attack_res2))
    assert len(res.attacks) == 2
    assert (
        res.total_damage
        == attack_res1.damage_result.total + attack_res2.damage_result.total
    )


def test_turn_result_last_attack_empty() -> None:
    res = TurnResult(attacks=())
    assert res.last_attack is None


def test_turn_context_last_attack_returns_last() -> None:
    attack1 = _make_attack_result(HitOutcome.HIT)
    attack2 = _make_attack_result(HitOutcome.CRIT)

    res = TurnResult(attacks=(attack1, attack2))

    assert res.last_attack == attack2


def test_turn_result_had_hit_false_for_empty() -> None:
    res = TurnResult(attacks=())
    assert res.had_hit is False


def test_turn_result_had_hit_false_for_all_misses() -> None:
    attack1 = _make_attack_result(HitOutcome.MISS)
    attack2 = _make_attack_result(HitOutcome.MISS)

    res = TurnResult(attacks=(attack1, attack2))

    assert res.had_hit is False


def test_turn_result_had_hit_true_for_hit() -> None:
    attack1 = _make_attack_result(HitOutcome.MISS)
    attack2 = _make_attack_result(HitOutcome.HIT)

    res = TurnResult(attacks=(attack1, attack2))

    assert res.had_hit is True


def test_turn_result_had_hit_true_for_crit() -> None:
    attack1 = _make_attack_result(HitOutcome.MISS)
    attack2 = _make_attack_result(HitOutcome.CRIT)

    res = TurnResult(attacks=(attack1, attack2))

    assert res.had_hit is True


def test_turn_result_had_crit_false_for_empty() -> None:
    res = TurnResult(attacks=())
    assert res.had_crit is False


def test_turn_result_had_crit_false_without_crits() -> None:
    attack1 = _make_attack_result(HitOutcome.MISS)
    attack2 = _make_attack_result(HitOutcome.HIT)

    res = TurnResult(attacks=(attack1, attack2))

    assert res.had_crit is False


def test_turn_result_had_crit_true_when_any_crit() -> None:
    attack1 = _make_attack_result(HitOutcome.HIT)
    attack2 = _make_attack_result(HitOutcome.CRIT)

    res = TurnResult(attacks=(attack1, attack2))

    assert res.had_crit is True


def test_turn_budget_spec_invalid_negative_actions_or_bonus_actions() -> None:
    with pytest.raises(InvalidInputError, match='Number of actions cannot be negative'):
        TurnBudgetSpec(actions=-1)

    with pytest.raises(
        InvalidInputError, match='Number of bonus actions cannot be negative'
    ):
        TurnBudgetSpec(bonus_actions=-1)
