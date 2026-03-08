import pytest

from bg3sim.domain.attacks import AttackBonusRollResult, AttackResult, AttackRollResult
from bg3sim.domain.damages import DamageResult
from bg3sim.domain.types import HitOutcome
from bg3sim.engine.context import TurnContext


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


def test_turn_context_last_attack_empty() -> None:
    ctx = TurnContext(attacks=())
    assert ctx.last_attack is None


def test_turn_context_last_attack_returns_last() -> None:
    attack1 = _make_attack_result(HitOutcome.HIT)
    attack2 = _make_attack_result(HitOutcome.CRIT)

    ctx = TurnContext(attacks=(attack1, attack2))

    assert ctx.last_attack == attack2


def test_turn_context_had_hit_false_for_empty() -> None:
    ctx = TurnContext(attacks=())
    assert ctx.had_hit is False


def test_turn_context_had_hit_false_for_all_misses() -> None:
    attack1 = _make_attack_result(HitOutcome.MISS)
    attack2 = _make_attack_result(HitOutcome.MISS)

    ctx = TurnContext(attacks=(attack1, attack2))

    assert ctx.had_hit is False


def test_turn_context_had_hit_true_for_hit() -> None:
    attack1 = _make_attack_result(HitOutcome.MISS)
    attack2 = _make_attack_result(HitOutcome.HIT)

    ctx = TurnContext(attacks=(attack1, attack2))

    assert ctx.had_hit is True


def test_turn_context_had_hit_true_for_crit() -> None:
    attack1 = _make_attack_result(HitOutcome.MISS)
    attack2 = _make_attack_result(HitOutcome.CRIT)

    ctx = TurnContext(attacks=(attack1, attack2))

    assert ctx.had_hit is True


def test_turn_context_had_crit_false_for_empty() -> None:
    ctx = TurnContext(attacks=())
    assert ctx.had_crit is False


def test_turn_context_had_crit_false_without_crits() -> None:
    attack1 = _make_attack_result(HitOutcome.MISS)
    attack2 = _make_attack_result(HitOutcome.HIT)

    ctx = TurnContext(attacks=(attack1, attack2))

    assert ctx.had_crit is False


def test_turn_context_had_crit_true_when_any_crit() -> None:
    attack1 = _make_attack_result(HitOutcome.HIT)
    attack2 = _make_attack_result(HitOutcome.CRIT)

    ctx = TurnContext(attacks=(attack1, attack2))

    assert ctx.had_crit is True
