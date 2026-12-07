import math
from collections.abc import Sequence
from concurrent.futures import BrokenExecutor, Executor

from bg3sim.application.dto.simulation_requests import (
    AcSweepRequest,
    TurnSimulationRequest,
)
from bg3sim.application.dto.simulation_results import (
    AcSweepResult,
    AcSweepRowResult,
    TurnSimulationResult,
)
from bg3sim.application.exceptions import (
    UseCaseExecutionError,
    UseCaseUnavailableError,
    UseCaseValidationError,
)
from bg3sim.application.limits import RequestLimits, TurnWork
from bg3sim.domain.exceptions import DomainError, TurnPlanValidationError
from bg3sim.domain.turns import TurnBudgetSpec, TurnPlan
from bg3sim.domain.validation import validate_turn_plan
from bg3sim.engine.exceptions import EngineError
from bg3sim.engine.rng import RNG
from bg3sim.engine.simulation import iter_turns
from bg3sim.reporting.exceptions import ReportingError
from bg3sim.reporting.metrics import TurnStats
from bg3sim.scenarios.exceptions import ScenarioError
from bg3sim.scenarios.sweep import sweep_ac_seeded

# Failures raised while a validated request executes; reported as execution errors.
_EXECUTION_ERRORS = (DomainError, EngineError, ReportingError, ScenarioError)


class SimulationService:
    """
    Application-layer orchestration for simulation use cases.

    Requests are validated up front (UseCaseValidationError, a client error);
    anything that fails afterwards is wrapped in UseCaseExecutionError.

    ``sweep_executor`` (such as a process pool) simulates a sweep's ACs in
    parallel. Without one, a sweep runs in this process. The results are the
    same either way.
    """

    def __init__(
        self,
        sweep_executor: Executor | None = None,
        limits: RequestLimits = RequestLimits(),
    ) -> None:
        self._limits = limits
        self._sweep_executor = sweep_executor

    def simulate_turns(self, request: TurnSimulationRequest) -> TurnSimulationResult:
        _validate_n_turns(request.n_turns)
        if request.n_turns > self._limits.max_turns:
            raise UseCaseValidationError(
                f'A run can simulate at most {self._limits.max_turns:,} turns; '
                f'this one asked for {request.n_turns:,}.'
            )
        if request.target_ac <= 0:
            raise UseCaseValidationError('target_ac must be positive')
        _validate_plan_fits_budget(request.plan, request.budget_spec)
        _validate_turn_cost(request.plan, self._limits)

        try:
            # Folded turn by turn: the run's results are never all in memory.
            stats = TurnStats.of(
                iter_turns(
                    rng=RNG(seed=request.seed),
                    plan=request.plan,
                    target_ac=request.target_ac,
                    n_turns=request.n_turns,
                    budget_spec=request.budget_spec,
                    defenses=request.defenses,
                    save_bonuses=request.save_bonuses,
                )
            )
            metrics = stats.metrics()
            damage_by_source = stats.mean_damage_by_source()
        except _EXECUTION_ERRORS as exc:
            raise UseCaseExecutionError(f'Failed to simulate turns: {exc}') from exc

        return TurnSimulationResult(
            metrics=metrics,
            sample_size=request.n_turns,
            seed=request.seed,
            damage_by_source=damage_by_source,
        )

    def sweep_ac(self, request: AcSweepRequest) -> AcSweepResult:
        _validate_n_turns(request.n_turns)
        _validate_ac_values(request.ac_values)
        limits = self._limits
        if request.n_turns > limits.max_sweep_turns:
            raise UseCaseValidationError(
                f'A chart can simulate at most {limits.max_sweep_turns:,} turns '
                f'per AC; this one asked for {request.n_turns:,}.'
            )
        if len(request.ac_values) > limits.max_sweep_acs:
            raise UseCaseValidationError(
                f'A chart can cover at most {limits.max_sweep_acs} ACs; '
                f'this one asked for {len(request.ac_values)}.'
            )
        _validate_plan_fits_budget(request.plan, request.budget_spec)
        _validate_turn_cost(request.plan, limits)

        try:
            # One fresh RNG(seed) per AC (D4): a row equals simulate_turns at
            # that AC with the same seed, whichever other ACs are requested.
            sweep_rows = sweep_ac_seeded(
                seed=request.seed,
                plan=request.plan,
                ac_range=sorted(request.ac_values),
                n_turns=request.n_turns,
                budget_spec=request.budget_spec,
                executor=self._sweep_executor,
                defenses=request.defenses,
                save_bonuses=request.save_bonuses,
            )
        except BrokenExecutor as exc:
            # A worker process died, e.g. out of memory. The pool replaces
            # itself (api/sweep_pool.py), so a retry should work.
            raise UseCaseUnavailableError(
                'A simulation worker stopped and was restarted. '
                'Run the simulation again.'
            ) from exc
        except _EXECUTION_ERRORS as exc:
            raise UseCaseExecutionError(f'Failed to sweep AC: {exc}') from exc

        return AcSweepResult(
            rows=tuple(
                AcSweepRowResult(
                    ac=row.ac, metrics=row.metrics, sample_size=request.n_turns
                )
                for row in sweep_rows
            ),
            seed=request.seed,
        )


def _validate_n_turns(n_turns: int) -> None:
    if n_turns <= 0:
        raise UseCaseValidationError('n_turns must be positive')


def _validate_ac_values(ac_values: Sequence[int]) -> None:
    if not ac_values:
        raise UseCaseValidationError('ac_values cannot be empty')
    if any(ac <= 0 for ac in ac_values):
        raise UseCaseValidationError('ac_values must all be positive')


def _validate_turn_cost(plan: TurnPlan, limits: RequestLimits) -> None:
    """Refuse a turn that costs more to simulate than the cap allows (L1b)."""
    work = TurnWork.of(plan)
    if work.cost <= limits.max_turn_cost:
        return
    # Rounded up, so a turn just over the cap never reads as "1.0 times".
    times = math.ceil(work.cost / limits.max_turn_cost * 10) / 10
    raise UseCaseValidationError(
        f'This turn is too big to simulate: about {times:.1f} times what the '
        f'server allows. It makes {work.rolls:,} attack rolls or saves, with '
        f'{work.parts:,} to-hit and damage parts and {work.dice:,} dice in all. '
        'Remove some attacks, bonuses or dice.'
    )


def _validate_plan_fits_budget(plan: TurnPlan, budget_spec: TurnBudgetSpec) -> None:
    try:
        validate_turn_plan(plan, budget_spec)
    except TurnPlanValidationError as exc:
        raise UseCaseValidationError(str(exc)) from exc
