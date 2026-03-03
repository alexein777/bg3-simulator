import pytest

from bg3sim.domain.attacks import (
    AttackBonus,
    AttackBonusRollResult,
    AttackProfile,
    AttackResult,
    AttackRollResult,
)
from bg3sim.domain.damages import DamageContribution, DamageProfile, DamageResult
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
    with pytest.raises(ValueError, match='Attack actions cannot be free'):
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


def test_turn_plan_invalid_empty_steps() -> None:
    with pytest.raises(
        ValueError, match='TurnPlan must contain a non-empty sequence of steps'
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


def test_turn_budget_spec_invalid_negative_actions_or_bonus_actions() -> None:
    with pytest.raises(ValueError, match='Number of actions cannot be negative'):
        TurnBudgetSpec(actions=-1)

    with pytest.raises(ValueError, match='Number of bonus actions cannot be negative'):
        TurnBudgetSpec(bonus_actions=-1)
