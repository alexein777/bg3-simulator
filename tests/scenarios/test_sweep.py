from concurrent.futures import ProcessPoolExecutor
from multiprocessing import get_context

import pytest

from bg3sim.domain.defenses import DamageDefenses
from bg3sim.domain.types import DamageType
from bg3sim.engine.rng import RNG
from bg3sim.engine.simulation import simulate_turns
from bg3sim.reporting.metrics import TurnSimulationMetrics
from bg3sim.scenarios.exceptions import ScenarioLookupError, ScenarioValidationError
from bg3sim.scenarios.sweep import (
    AcMetricsRow,
    SweepRow,
    sweep_ac,
    sweep_ac_seeded,
)
from tests.support import InlineExecutor, action_and_bonus_action_plan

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


def _metrics_at(ac: int, seed: int, n_turns: int) -> TurnSimulationMetrics:
    return TurnSimulationMetrics.from_result(
        simulate_turns(RNG(seed=seed), PLAN, ac, n_turns=n_turns, budget_spec=BUDGET)
    )


def test_sweep_ac_seeded_gives_each_ac_a_fresh_stream_from_the_seed() -> None:
    rows = sweep_ac_seeded(5, PLAN, [14, 12], n_turns=20, budget_spec=BUDGET)

    assert rows == [
        AcMetricsRow(ac=14, metrics=_metrics_at(14, seed=5, n_turns=20)),
        AcMetricsRow(ac=12, metrics=_metrics_at(12, seed=5, n_turns=20)),
    ]


def test_sweep_ac_seeded_rows_do_not_depend_on_the_other_acs() -> None:
    alone = sweep_ac_seeded(5, PLAN, [14], n_turns=20, budget_spec=BUDGET)
    together = sweep_ac_seeded(5, PLAN, [10, 12, 14], n_turns=20, budget_spec=BUDGET)

    assert together[2] == alone[0]


def test_sweep_ac_seeded_without_a_seed_still_simulates_every_ac() -> None:
    rows = sweep_ac_seeded(None, PLAN, [12, 14], n_turns=10, budget_spec=BUDGET)

    assert [row.ac for row in rows] == [12, 14]


def test_sweep_ac_seeded_runs_every_ac_through_the_executor() -> None:
    executor = InlineExecutor()

    rows = sweep_ac_seeded(5, PLAN, [12, 14], 20, BUDGET, executor=executor)

    assert executor.submitted == 2
    assert rows == sweep_ac_seeded(5, PLAN, [12, 14], n_turns=20, budget_spec=BUDGET)


def test_sweep_ac_seeded_in_worker_processes_matches_the_serial_sweep() -> None:
    # A real pool: jobs and metrics must survive pickling, and workers must
    # rebuild the same RNG streams.
    resistant = DamageDefenses(resistances={DamageType.PIERCING})
    with ProcessPoolExecutor(max_workers=2, mp_context=get_context('spawn')) as pool:
        rows = sweep_ac_seeded(7, PLAN, [16, 10, 13], 50, BUDGET, executor=pool)
        resisted = sweep_ac_seeded(
            7, PLAN, [16, 10], 50, BUDGET, executor=pool, defenses=resistant
        )

    assert rows == sweep_ac_seeded(
        7, PLAN, [16, 10, 13], n_turns=50, budget_spec=BUDGET
    )
    assert resisted == sweep_ac_seeded(
        7, PLAN, [16, 10], 50, BUDGET, defenses=resistant
    )
    assert resisted[0].metrics.total_damage < rows[0].metrics.total_damage


def test_sweep_row_lookup() -> None:
    rows = sweep_ac(RNG(seed=1), PLAN, [12, 14], n_turns=30, budget_spec=BUDGET)

    assert SweepRow.get_by_ac(rows, 14) is rows[1]
    with pytest.raises(ScenarioLookupError, match='No row found for AC 99'):
        SweepRow.get_by_ac(rows, 99)
