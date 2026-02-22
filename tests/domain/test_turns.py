import pytest

from bg3sim.domain.attacks import (
    AttackBonusRollResult,
    AttackProfile,
    AttackResult,
    AttackRollResult,
)
from bg3sim.domain.damages import DamageContribution, DamageResult
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.turns import TurnPlan, TurnResult
from bg3sim.domain.types import HitOutcome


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


def test_turn_plan_invalid_empty_actions() -> None:
    with pytest.raises(ValueError, match='actions cannot be None'):
        TurnPlan(actions=None)  # type: ignore


def test_turn_plan_invalid_empty_bonus_actions() -> None:
    with pytest.raises(ValueError, match='bonus_actions cannot be None'):
        TurnPlan(bonus_actions=None)  # type: ignore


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
    assert len(res.attacks) == 2
    assert (
        res.total_damage
        == attack_res1.damage_result.total + attack_res2.damage_result.total
    )
    assert len(res.attacks) == 2
    assert (
        res.total_damage
        == attack_res1.damage_result.total + attack_res2.damage_result.total
    )
