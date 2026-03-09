from bg3sim.domain.predicates import (
    And,
    HadCrit,
    HadHit,
    LastAttackWasCrit,
    Not,
    Or,
    Predicate,
)
from bg3sim.domain.turns import TurnResult
from bg3sim.domain.types import HitOutcome


def test_and(mocker) -> None:
    pred1 = mocker.Mock(spec=Predicate, return_value=True)
    pred2 = mocker.Mock(spec=Predicate, return_value=False)

    and_pred = And(predicates=(pred1, pred2))

    turn_result = mocker.Mock(spec=TurnResult)
    assert and_pred.satisfied(turn_result) is False

    pred2.return_value = True
    assert and_pred.satisfied(turn_result) is True


def test_or(mocker) -> None:
    pred1 = mocker.Mock(spec=Predicate, return_value=False)
    pred2 = mocker.Mock(spec=Predicate, return_value=False)

    or_pred = Or(predicates=(pred1, pred2))

    turn_result = mocker.Mock(spec=TurnResult)
    assert or_pred.satisfied(turn_result) is False

    pred2.return_value = True
    assert or_pred.satisfied(turn_result) is True


def test_not(mocker) -> None:
    pred = mocker.Mock(spec=Predicate, return_value=True)

    not_pred = Not(predicate=pred)

    turn_result = mocker.Mock(spec=TurnResult)
    assert not_pred.satisfied(turn_result) is False

    pred.return_value = False
    assert not_pred.satisfied(turn_result) is True


def test_had_hit(mocker) -> None:
    turn_result = mocker.Mock(spec=TurnResult, had_hit=True)

    pred = HadHit()
    assert pred(turn_result) is True

    turn_result.had_hit = False
    assert pred(turn_result) is False


def test_had_crit(mocker) -> None:
    turn_result = mocker.Mock(spec=TurnResult, had_crit=True)

    pred = HadCrit()
    assert pred(turn_result) is True

    turn_result.had_crit = False
    assert pred(turn_result) is False


def test_last_attack_was_crit(mocker) -> None:
    turn_result = mocker.Mock(spec=TurnResult)

    # No attacks
    turn_result.last_attack = None
    pred = LastAttackWasCrit()
    assert pred(turn_result) is False

    # Last attack was a hit, not a crit
    last_attack = mocker.Mock(hit_outcome=HitOutcome.HIT)
    turn_result.last_attack = last_attack
    assert pred(turn_result) is False

    # Last attack was a crit
    last_attack.hit_outcome = HitOutcome.CRIT
    assert pred(turn_result) is True
