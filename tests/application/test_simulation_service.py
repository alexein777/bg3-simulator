from concurrent.futures.process import BrokenProcessPool
from dataclasses import replace
from typing import Any

import pytest
from pytest_mock import MockerFixture

from bg3sim.application.dto.simulation_requests import (
    AcSweepRequest,
    TurnSimulationRequest,
)
from bg3sim.application.exceptions import (
    UseCaseExecutionError,
    UseCaseUnavailableError,
    UseCaseValidationError,
)
from bg3sim.application.limits import RequestLimits
from bg3sim.application.services.simulation_service import SimulationService
from bg3sim.domain.defenses import DamageDefenses
from bg3sim.domain.exceptions import TurnPlanValidationError
from bg3sim.domain.turns import TurnBudgetSpec
from bg3sim.domain.types import DamageType
from bg3sim.engine.exceptions import EngineInvariantError
from bg3sim.engine.rng import RNG
from bg3sim.engine.simulation import simulate_turns
from bg3sim.reporting.aggregate import mean_damage_by_source
from bg3sim.reporting.metrics import TurnSimulationMetrics
from tests.support import InlineExecutor, action_and_bonus_action_plan

PLAN, BUDGET = action_and_bonus_action_plan()
SERVICE = SimulationService()


TURN_REQUEST = TurnSimulationRequest(
    plan=PLAN, target_ac=16, n_turns=300, seed=123, budget_spec=BUDGET
)
SWEEP_REQUEST = AcSweepRequest(
    plan=PLAN, ac_values=[18, 14, 16], n_turns=200, seed=42, budget_spec=BUDGET
)


def _turn_request(**overrides: Any) -> TurnSimulationRequest:
    return replace(TURN_REQUEST, **overrides)


def _sweep_request(**overrides: Any) -> AcSweepRequest:
    return replace(SWEEP_REQUEST, **overrides)


def test_simulate_turns_returns_metrics_of_a_seeded_run() -> None:
    result = SERVICE.simulate_turns(_turn_request())

    expected = simulate_turns(RNG(seed=123), PLAN, 16, n_turns=300, budget_spec=BUDGET)
    assert result.sample_size == 300
    assert result.seed == 123
    assert result.metrics == TurnSimulationMetrics.from_result(expected)
    assert result.damage_by_source == mean_damage_by_source(expected)


def test_simulate_turns_simulates_against_the_targets_defenses() -> None:
    defenses = DamageDefenses(resistances={DamageType.PIERCING})

    result = SERVICE.simulate_turns(_turn_request(defenses=defenses))

    expected = simulate_turns(
        RNG(seed=123), PLAN, 16, 300, budget_spec=BUDGET, defenses=defenses
    )
    assert result.metrics == TurnSimulationMetrics.from_result(expected)
    assert result.damage_by_source == mean_damage_by_source(expected)
    assert (
        result.metrics.mean_damage
        < SERVICE.simulate_turns(_turn_request()).metrics.mean_damage
    )


def test_simulate_turns_is_deterministic_with_seed() -> None:
    assert SERVICE.simulate_turns(_turn_request()) == SERVICE.simulate_turns(
        _turn_request()
    )


@pytest.mark.parametrize(
    ('overrides', 'message'),
    [
        ({'n_turns': 0}, 'n_turns must be positive'),
        ({'target_ac': 0}, 'target_ac must be positive'),
    ],
)
def test_simulate_turns_rejects_invalid_parameters(
    overrides: dict[str, Any], message: str
) -> None:
    with pytest.raises(UseCaseValidationError, match=message):
        SERVICE.simulate_turns(_turn_request(**overrides))


def test_simulate_turns_rejects_plan_exceeding_budget_as_validation_error() -> None:
    # Regression: this used to surface as an execution error (HTTP 500).
    with pytest.raises(
        UseCaseValidationError, match='TurnPlan requires 1 actions but budget has 0'
    ) as exc_info:
        SERVICE.simulate_turns(
            _turn_request(budget_spec=TurnBudgetSpec(actions=0, bonus_actions=0))
        )

    assert isinstance(exc_info.value.__cause__, TurnPlanValidationError)


def test_simulate_turns_wraps_execution_failures(mocker: MockerFixture) -> None:
    failure = EngineInvariantError('impossible state')
    mocker.patch(
        'bg3sim.application.services.simulation_service.iter_turns',
        side_effect=failure,
    )

    with pytest.raises(
        UseCaseExecutionError, match='Failed to simulate turns: impossible state'
    ) as exc_info:
        SERVICE.simulate_turns(_turn_request())

    assert exc_info.value.__cause__ is failure


def test_sweep_ac_returns_rows_sorted_by_ac() -> None:
    result = SERVICE.sweep_ac(_sweep_request())

    assert result.seed == 42
    assert [row.ac for row in result.rows] == [14, 16, 18]
    assert all(row.sample_size == 200 for row in result.rows)
    # Lower AC is easier to hit.
    easiest, hardest = result.rows[0].metrics.hit_rate, result.rows[-1].metrics.hit_rate
    assert easiest is not None and hardest is not None
    assert easiest > hardest


def test_sweep_ac_rows_equal_single_ac_simulations_with_the_same_seed() -> None:
    # Decision D4: each AC has its own RNG(seed), so a chart point matches /turns.
    result = SERVICE.sweep_ac(_sweep_request())

    for row in result.rows:
        single = simulate_turns(
            RNG(seed=42), PLAN, row.ac, n_turns=200, budget_spec=BUDGET
        )
        assert row.metrics == TurnSimulationMetrics.from_result(single)


def test_sweep_ac_simulates_every_ac_against_the_targets_defenses() -> None:
    defenses = DamageDefenses(immunities={DamageType.PIERCING})

    result = SERVICE.sweep_ac(_sweep_request(defenses=defenses))

    for row in result.rows:
        single = simulate_turns(
            RNG(seed=42), PLAN, row.ac, 200, budget_spec=BUDGET, defenses=defenses
        )
        assert row.metrics == TurnSimulationMetrics.from_result(single)
        assert row.metrics.total_damage == 0


@pytest.mark.parametrize(
    ('overrides', 'message'),
    [
        ({'n_turns': 0}, 'n_turns must be positive'),
        ({'ac_values': []}, 'ac_values cannot be empty'),
        ({'ac_values': [12, 0]}, 'ac_values must all be positive'),
        (
            {'budget_spec': TurnBudgetSpec(actions=1, bonus_actions=0)},
            'TurnPlan requires 1 bonus actions but budget has 0',
        ),
    ],
)
def test_sweep_ac_rejects_invalid_requests(
    overrides: dict[str, Any], message: str
) -> None:
    with pytest.raises(UseCaseValidationError, match=message):
        SERVICE.sweep_ac(_sweep_request(**overrides))


def test_sweep_ac_wraps_execution_failures(mocker: MockerFixture) -> None:
    mocker.patch(
        'bg3sim.application.services.simulation_service.sweep_ac_seeded',
        side_effect=EngineInvariantError('impossible state'),
    )

    with pytest.raises(
        UseCaseExecutionError, match='Failed to sweep AC: impossible state'
    ):
        SERVICE.sweep_ac(_sweep_request())


def test_sweep_ac_simulates_every_ac_on_the_sweep_executor() -> None:
    executor = InlineExecutor()
    service = SimulationService(sweep_executor=executor)

    result = service.sweep_ac(_sweep_request())

    assert executor.submitted == 3
    assert result == SERVICE.sweep_ac(_sweep_request())


def test_sweep_ac_reports_a_dead_worker_process_as_worth_retrying(
    mocker: MockerFixture,
) -> None:
    # The pool replaces itself (SweepPool), so the next sweep should work.
    crash = BrokenProcessPool('a worker process died')
    mocker.patch(
        'bg3sim.application.services.simulation_service.sweep_ac_seeded',
        side_effect=crash,
    )

    with pytest.raises(UseCaseUnavailableError, match='was restarted') as exc_info:
        SERVICE.sweep_ac(_sweep_request())

    assert exc_info.value.retry_after == 1
    assert exc_info.value.__cause__ is crash


# --- Request limits (roadmap L1) -------------------------------------------------

SMALL = SimulationService(
    limits=RequestLimits(max_turns=300, max_sweep_turns=200, max_sweep_acs=3)
)


def test_runs_and_sweeps_at_the_limits_are_served() -> None:
    assert SMALL.simulate_turns(_turn_request(n_turns=300)).sample_size == 300
    assert len(SMALL.sweep_ac(_sweep_request(n_turns=200)).rows) == 3


@pytest.mark.parametrize(
    ('call', 'message'),
    [
        (
            lambda: SMALL.simulate_turns(_turn_request(n_turns=301)),
            'A run can simulate at most 300 turns; this one asked for 301.',
        ),
        (
            lambda: SMALL.sweep_ac(_sweep_request(n_turns=201)),
            'A chart can simulate at most 200 turns per AC; this one asked for 201.',
        ),
        (
            lambda: SMALL.sweep_ac(_sweep_request(ac_values=[10, 12, 14, 16])),
            'A chart can cover at most 3 ACs; this one asked for 4.',
        ),
    ],
)
def test_requests_over_the_limits_are_client_errors(call: Any, message: str) -> None:
    with pytest.raises(UseCaseValidationError) as exc_info:
        call()

    assert str(exc_info.value) == message


def test_the_default_limits_fit_everything_the_app_sends() -> None:
    limits = RequestLimits()

    # Precise runs, and a chart of up to 14 ACs at 10,000 turns each (D9).
    assert (limits.max_turns, limits.max_sweep_turns) == (100_000, 10_000)
    assert limits.max_sweep_acs >= 14
    assert SERVICE.simulate_turns(_turn_request(n_turns=300)).sample_size == 300
    with pytest.raises(UseCaseValidationError, match='at most 100,000 turns'):
        SERVICE.simulate_turns(_turn_request(n_turns=100_001))


# --- Turn cost (roadmap L1b) -----------------------------------------------------

# The test plan's two rapier attacks cost an estimated 12.4 (TurnWork.cost).
TOO_BIG = (
    'This turn is too big to simulate: about {times} times what the server '
    'allows. It makes 2 attack rolls or saves, with 4 to-hit and damage parts '
    'and 2 dice in all. Remove some attacks, bonuses or dice.'
)


def test_a_turn_within_the_cost_cap_is_served() -> None:
    service = SimulationService(limits=RequestLimits(max_turn_cost=13))

    assert service.simulate_turns(_turn_request()).sample_size == 300
    assert len(service.sweep_ac(_sweep_request()).rows) == 3


@pytest.mark.parametrize(
    ('cap', 'times'),
    # Rounded up to a tenth: 12.4 / 12 is 1.03, which reads 1.1, not 1.0.
    [(6, '2.1'), (12, '1.1')],
)
def test_a_turn_over_the_cost_cap_is_refused_on_both_routes(
    cap: int, times: str
) -> None:
    service = SimulationService(limits=RequestLimits(max_turn_cost=cap))

    for call in (
        lambda: service.simulate_turns(_turn_request()),
        lambda: service.sweep_ac(_sweep_request()),
    ):
        with pytest.raises(UseCaseValidationError) as exc_info:
            call()
        assert str(exc_info.value) == TOO_BIG.format(times=times)


@pytest.mark.parametrize(
    'field', ['max_turns', 'max_sweep_turns', 'max_sweep_acs', 'max_turn_cost']
)
def test_limits_must_be_positive(field: str) -> None:
    with pytest.raises(ValueError, match=f'{field} must be at least 1'):
        RequestLimits(**{field: 0})
