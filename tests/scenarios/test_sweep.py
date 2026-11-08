import pytest

from bg3sim.engine.rng import RNG
from bg3sim.engine.simulation import simulate_turns
from bg3sim.reporting.metrics import TurnSimulationMetrics
from bg3sim.scenarios.exceptions import ScenarioLookupError, ScenarioValidationError
from bg3sim.scenarios.sweep import SweepRow, sweep_ac, sweep_ac_seeded
from tests.support import action_and_bonus_action_plan

PLAN, BUDGET = action_and_bonus_action_plan()


@pytest.mark.parametrize(
    ('ac_range', 'n_turns', 'message'),
    [
        ([], 100, 'AC range cannot be empty'),
        ([0, 10, 12], 100, 'AC values must be positive integers'),
        ([12, 14], 0, 'Number of turns must be a positive integer'),
    ],
)
def test_sweeps_reject_invalid_input(
    ac_range: list[int], n_turns: int, message: str
) -> None:
    with pytest.raises(ScenarioValidationError, match=message):
        sweep_ac(RNG(seed=1), PLAN, ac_range, n_turns=n_turns, budget_spec=BUDGET)
    with pytest.raises(ScenarioValidationError, match=message):
        sweep_ac_seeded(1, PLAN, ac_range, n_turns=n_turns, budget_spec=BUDGET)


def test_sweep_ac_returns_one_row_per_ac_in_the_given_order() -> None:
    rows = sweep_ac(RNG(seed=1), PLAN, [16, 12, 14], n_turns=30, budget_spec=BUDGET)

    assert [row.ac for row in rows] == [16, 12, 14]
    assert all(len(row.result.turns) == 30 for row in rows)
    assert all(
        row.metrics == TurnSimulationMetrics.from_result(row.result) for row in rows
    )


def test_sweep_ac_accepts_a_generator() -> None:
    # Regression: the AC iterable used to be consumed twice, yielding no rows.
    rows = sweep_ac(
        RNG(seed=1), PLAN, (ac for ac in [12, 14]), n_turns=10, budget_spec=BUDGET
    )

    assert [row.ac for row in rows] == [12, 14]


def test_sweep_ac_draws_every_ac_from_one_rng_stream() -> None:
    rng = RNG(seed=5)
    rows = sweep_ac(rng, PLAN, [12, 14], n_turns=20, budget_spec=BUDGET)

    replay = RNG(seed=5)
    expected_12 = simulate_turns(replay, PLAN, 12, n_turns=20, budget_spec=BUDGET)
    expected_14 = simulate_turns(replay, PLAN, 14, n_turns=20, budget_spec=BUDGET)

    assert [row.result for row in rows] == [expected_12, expected_14]


def test_sweep_ac_seeded_gives_each_ac_a_fresh_stream_from_the_seed() -> None:
    rows = sweep_ac_seeded(5, PLAN, [12, 14], n_turns=20, budget_spec=BUDGET)

    assert [row.result for row in rows] == [
        simulate_turns(RNG(seed=5), PLAN, ac, n_turns=20, budget_spec=BUDGET)
        for ac in (12, 14)
    ]


def test_sweep_ac_seeded_rows_do_not_depend_on_the_other_acs() -> None:
    alone = sweep_ac_seeded(5, PLAN, [14], n_turns=20, budget_spec=BUDGET)
    together = sweep_ac_seeded(5, PLAN, [10, 12, 14], n_turns=20, budget_spec=BUDGET)

    assert together[2].result == alone[0].result


def test_sweep_ac_seeded_without_a_seed_still_simulates_every_ac() -> None:
    rows = sweep_ac_seeded(None, PLAN, [12, 14], n_turns=10, budget_spec=BUDGET)

    assert [(row.ac, len(row.result.turns)) for row in rows] == [(12, 10), (14, 10)]


def test_sweep_row_lookup() -> None:
    rows = sweep_ac(RNG(seed=1), PLAN, [12, 14], n_turns=30, budget_spec=BUDGET)

    assert SweepRow.get_by_ac(rows, 14) is rows[1]
    with pytest.raises(ScenarioLookupError, match='No row found for AC 99'):
        SweepRow.get_by_ac(rows, 99)
