import re
from types import SimpleNamespace

import pytest

from bg3sim.domain.attacks import AttackResult
from bg3sim.domain.turns import TurnResult
from bg3sim.domain.types import HitOutcome
from bg3sim.engine.exceptions import SimulationParameterError
from bg3sim.engine.simulation import TurnsSimResult
from bg3sim.reporting.exceptions import ReportingValidationError
from bg3sim.reporting.metrics import (
    TurnSimulationMetrics,
    crit_rate,
    hit_rate,
    max_damage,
    mean_damage,
    median_damage,
    miss_rate,
    p90_damage,
    p95_damage,
    stddev_damage,
    total_damage,
    zero_damage_rate,
)


@pytest.fixture
def fake_attack(mocker):
    """Factory used by tests in this module.

    ``mocker`` is the standard fixture provided by ``pytest-mock``; we use it
    instead of ``unittest.mock`` so that tests stick to a single mocking
    library.  The object returned behaves enough like an :class:`AttackResult`
    for the metrics helpers to consume it.
    """

    def _make(total: int, *, outcome: HitOutcome = HitOutcome.HIT, nat_roll: int = 10):
        a = mocker.Mock(
            spec=[
                'attack_roll_result',
                'damage_result',
                'total_damage',
                'hit_outcome',
            ]
        )
        a.total_damage = total
        a.hit_outcome = outcome
        # we only need the ``total`` attribute on the damage result
        a.damage_result = SimpleNamespace(total=total)
        a.attack_roll_result = SimpleNamespace(
            natural_roll=nat_roll, hit_outcome=outcome
        )
        return a

    return _make


@pytest.fixture
def turns_w_no_attacks() -> tuple[TurnResult]:
    return (TurnResult([]), TurnResult([]))


def test_total_damage_zero_for_turns_or_attacks(turns_w_no_attacks) -> None:
    assert total_damage([]) == 0
    assert total_damage(turns_w_no_attacks) == 0


def test_total_damage_deterministic(fake_attack) -> None:
    # two turns, each with a few mocked attacks; totals should add up exactly
    t1 = TurnResult([fake_attack(5), fake_attack(3)])
    t2 = TurnResult([fake_attack(2)])
    assert total_damage((t1, t2)) == 10


def test_max_damage_is_none_for_no_turns() -> None:
    max_dmg = max_damage([])
    assert max_dmg is None


def test_max_damage_is_zero_for_turns_with_no_attacks(turns_w_no_attacks) -> None:
    max_dmg = max_damage(turns_w_no_attacks)
    assert max_dmg == 0


def test_max_damage_deterministic(fake_attack) -> None:
    t1 = TurnResult([fake_attack(1), fake_attack(2)])
    t2 = TurnResult([fake_attack(10)])
    assert max_damage((t1, t2)) == 10


def test_mean_damage_is_none_for_no_turns() -> None:
    assert mean_damage([]) is None


def test_mean_damage_is_zero_for_turns_with_no_attacks(turns_w_no_attacks) -> None:
    assert mean_damage(turns_w_no_attacks) == 0


def test_mean_damage_deterministic(fake_attack) -> None:
    # three turns with totals 3, 4, 5 -> mean 4.0
    t1 = TurnResult([fake_attack(3)])
    t2 = TurnResult([fake_attack(4)])
    t3 = TurnResult([fake_attack(5)])
    assert mean_damage((t1, t2, t3)) == 4.0


def test_median_damage_is_none_for_no_turns() -> None:
    assert median_damage([]) is None


def test_median_damage_is_zero_for_turns_with_no_attacks(turns_w_no_attacks) -> None:
    assert median_damage(turns_w_no_attacks) == 0


def test_median_damage_deterministic(fake_attack) -> None:
    # three turns with totals 3, 4, 5 -> median 4.0
    t1 = TurnResult([fake_attack(3)])
    t2 = TurnResult([fake_attack(4)])
    t3 = TurnResult([fake_attack(5)])
    assert median_damage((t1, t2, t3)) == 4.0

    # four turns with totals 3, 4, 5, 6 -> median (4 + 5) / 2 = 4.5
    t4 = TurnResult([fake_attack(6)])
    assert median_damage((t1, t2, t3, t4)) == 4.5


def test_percentiles_is_none_for_no_turns() -> None:
    assert p90_damage([]) is None
    assert p95_damage([]) is None


def test_percentiles_is_zero_for_turns_with_no_attacks(turns_w_no_attacks) -> None:
    assert p90_damage(turns_w_no_attacks) == 0
    assert p95_damage(turns_w_no_attacks) == 0


def test_percentiles_deterministic(fake_attack) -> None:
    # five turns with totals 1, 2, 3, 4, 5 -> p90 = 4.6, p95 = 4.8
    t1 = TurnResult([fake_attack(1)])
    t2 = TurnResult([fake_attack(2)])
    t3 = TurnResult([fake_attack(3)])
    t4 = TurnResult([fake_attack(4)])
    t5 = TurnResult([fake_attack(5)])
    turns = (t1, t2, t3, t4, t5)
    assert p90_damage(turns) == 4.6
    assert p95_damage(turns) == 4.8


def test_stddev_damage_is_none_for_no_turns() -> None:
    assert stddev_damage([]) is None


def test_stddev_damage_is_zero_for_single_turn(fake_attack) -> None:
    turns = (TurnResult([fake_attack(7)]),)
    assert stddev_damage(turns) == 0.0


def test_stddev_damage_deterministic(fake_attack) -> None:
    # totals 1, 2, 3 -> sample stddev should be 1.0
    turns = (
        TurnResult([fake_attack(1)]),
        TurnResult([fake_attack(2)]),
        TurnResult([fake_attack(3)]),
    )
    assert stddev_damage(turns) == 1.0


def test_zero_damage_rate_zero_for_no_turns_or_attacks(turns_w_no_attacks) -> None:
    assert zero_damage_rate([]) == 0.0
    assert zero_damage_rate(turns_w_no_attacks) == 1.0  # all turns have zero damage


def test_zero_damage_rate_deterministic(fake_attack) -> None:
    # three turns with totals 0, 5, 10 -> zero damage rate 1/3
    t1 = TurnResult([fake_attack(0)])
    t2 = TurnResult([fake_attack(5)])
    t3 = TurnResult([fake_attack(10)])
    assert zero_damage_rate((t1, t2, t3)) == 1 / 3


def test_rates_zero_for_no_turns_or_attacks(turns_w_no_attacks) -> None:
    assert hit_rate([]) == 0
    assert crit_rate([]) == 0
    assert miss_rate([]) == 0
    assert zero_damage_rate([]) == 0.0
    assert hit_rate(turns_w_no_attacks) == 0
    assert crit_rate(turns_w_no_attacks) == 0
    assert miss_rate(turns_w_no_attacks) == 0
    assert zero_damage_rate(turns_w_no_attacks) == 1.0  # all turns have zero damage


def test_rates_with_data(fake_attack) -> None:
    one = fake_attack(10, outcome=HitOutcome.HIT)
    two = fake_attack(0, outcome=HitOutcome.MISS)
    three = fake_attack(20, outcome=HitOutcome.CRIT)

    turns = (TurnResult([one, two]), TurnResult([three]))
    assert total_damage(turns) == 30
    assert hit_rate(turns) == 2 / 3
    assert crit_rate(turns) == 1 / 3
    assert miss_rate(turns) == 1 / 3
    assert zero_damage_rate(turns) == 0.0  # one turn jas zero damage but others don't


def test_turnsimulationmetrics_integration(fake_attack) -> None:
    # build a tiny simulation result with a known mix of outcomes
    a = fake_attack(6, outcome=HitOutcome.HIT)
    b = fake_attack(0, outcome=HitOutcome.MISS, nat_roll=3)
    c = fake_attack(10, outcome=HitOutcome.CRIT)
    d = fake_attack(0, outcome=HitOutcome.MISS, nat_roll=1)

    t1 = TurnResult((a, b))
    t2 = TurnResult((c, d))
    sim = TurnsSimResult(turns=(t1, t2))

    tm = TurnSimulationMetrics(sim).calculate()
    assert tm.total_damage == 16
    assert tm.max_damage == 10
    # two turns with totals 6 and 10 → mean 8.0
    assert tm.mean_damage == 8.0
    assert tm.stddev_damage == 2.8284271247461903
    assert tm.median_damage == 8.0
    assert tm.p90_damage == 9.6  # 90th percentile of [6, 10] is 9.6
    assert tm.p95_damage == 9.8  # 95th percentile of [
    # four attacks: hit, miss, crit, miss
    assert tm.hit_rate == 0.5
    assert tm.crit_rate == 0.25
    assert tm.miss_rate == 0.5
    # one natural‑1 among the four rolls
    assert tm.nat1_rate == 0.25
    assert tm.zero_damage_rate == 0.0  # both turns dealt damage


def test_turnsimulationmetrics_invalid_input() -> None:
    # no turns -> error in constructor
    with pytest.raises(SimulationParameterError):
        TurnSimulationMetrics(TurnsSimResult(turns=()))

    # turns but no attacks
    empty_turn = TurnResult(())
    with pytest.raises(ReportingValidationError):
        TurnSimulationMetrics(TurnsSimResult(turns=(empty_turn,)))


def test_turnsimulationmetrics_access_metrics_raises_errors_if_not_calculated(
    fake_attack,
) -> None:
    a = fake_attack(2)
    t1 = TurnResult((a,))
    sim = TurnsSimResult(turns=(t1,))
    tm = TurnSimulationMetrics(sim)

    # parentheses in the literal message would be treated as grouping
    # tokens by `match` (a regex), so escape it before passing along.  we
    # could also simply capture the exception and compare the string directly.
    error_msg = 'Metrics not calculated yet, call calculate() first'
    safe = re.escape(error_msg)

    with pytest.raises(ReportingValidationError, match=safe):
        tm.total_damage

    with pytest.raises(ReportingValidationError, match=safe):
        tm.max_damage

    with pytest.raises(ReportingValidationError, match=safe):
        tm.mean_damage

    with pytest.raises(ReportingValidationError, match=safe):
        tm.hit_rate

    with pytest.raises(ReportingValidationError, match=safe):
        tm.crit_rate

    with pytest.raises(ReportingValidationError, match=safe):
        tm.miss_rate

    with pytest.raises(ReportingValidationError, match=safe):
        tm.nat1_rate


def test_turnsimulationmetrics_summary_alignment(fake_attack) -> None:
    # construct a scenario where we know all the relevant metrics
    a = fake_attack(3, outcome=HitOutcome.HIT)
    b = fake_attack(0, outcome=HitOutcome.MISS)
    t = TurnResult((a, b))
    sim = TurnsSimResult(turns=(t,))

    tm = TurnSimulationMetrics(sim).calculate()
    # sanity check of underlying numbers
    assert tm.total_damage == 3
    assert tm.max_damage == 3
    assert tm.mean_damage == 3.0
    assert tm.median_damage == 3.0
    assert tm.p90_damage == 3.0
    assert tm.p95_damage == 3.0
    assert tm.hit_rate == 0.5
    assert tm.crit_rate == 0.0
    assert tm.miss_rate == 0.5
    assert tm.nat1_rate == 0.0
    assert tm.zero_damage_rate == 0.0

    summary = tm.summary
    # every line should contain a colon separating label and value
    lines = summary.splitlines()
    assert len(lines) == 11

    # labels should be left‑justified, values right‑justified; we can check that
    # the colon positions are all equal
    colon_positions = [line.index(':') for line in lines]
    assert len(set(colon_positions)) == 1

    # the values themselves should line up (same end column) as well
    ends = [len(line) for line in lines]
    assert len(set(ends)) == 1

    # ensure the text contains the expected formatted numbers
    assert 'Mean damage' in summary
    assert 'Median damage' in summary
    assert 'Stddev damage' in summary
    assert 'P90 damage' in summary
    assert 'P95 damage' in summary
    assert 'Zero damage rate' in summary
    assert 'Hit rate' in summary
    assert 'Crit rate' in summary
    assert 'Miss rate' in summary
    assert '3.0' in summary
    assert '3.00' in summary
