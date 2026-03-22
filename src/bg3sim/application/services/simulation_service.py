from dataclasses import dataclass

from bg3sim.application.dto.simulation_requests import (
    AcSweepRequest,
    TurnSimulationRequest,
)
from bg3sim.application.dto.simulation_results import (
    AcSweepResult,
    AcSweepRowResult,
    TurnSimulationResult,
)
from bg3sim.application.exceptions import UseCaseExecutionError, UseCaseValidationError
from bg3sim.domain.exceptions import DomainError
from bg3sim.engine.exceptions import EngineError
from bg3sim.engine.rng import RNG
from bg3sim.engine.simulation import simulate_turns
from bg3sim.reporting.exceptions import ReportingError
from bg3sim.reporting.metrics import TurnSimulationMetrics
from bg3sim.scenarios.exceptions import ScenarioError
from bg3sim.scenarios.sweep import sweep_ac


@dataclass(slots=True)
class SimulationService:
    """Application-layer orchestration for simulation use cases."""

    def simulate_turns(self, request: TurnSimulationRequest) -> TurnSimulationResult:
        if request.n_turns <= 0:
            raise UseCaseValidationError('n_turns must be positive')

        if request.target_ac <= 0:
            raise UseCaseValidationError('target_ac must be positive')

        rng = RNG(seed=request.seed)
        try:
            sim_result = simulate_turns(
                rng=rng,
                plan=request.plan,
                target_ac=request.target_ac,
                n_turns=request.n_turns,
                budget_spec=request.budget_spec,
            )
            metrics = TurnSimulationMetrics(sim_result).calculate()
        except (DomainError, EngineError, ReportingError, ScenarioError) as exc:
            raise UseCaseExecutionError(f'Failed to simulate turns: {exc}') from exc

        return TurnSimulationResult(
            metrics=metrics,
            sample_size=request.n_turns,
            seed=request.seed,
        )

    def sweep_ac(self, request: AcSweepRequest) -> AcSweepResult:
        if request.n_turns <= 0:
            raise UseCaseValidationError('n_turns must be positive')

        if not request.ac_values:
            raise UseCaseValidationError('ac_values cannot be empty')

        rng = RNG(seed=request.seed)
        try:
            sweep_rows = sweep_ac(
                rng=rng,
                plan=request.plan,
                ac_range=sorted(request.ac_values),
                n_turns=request.n_turns,
                budget_spec=request.budget_spec,
            )
        except (DomainError, EngineError, ReportingError, ScenarioError) as exc:
            raise UseCaseExecutionError(f'Failed to sweep AC: {exc}') from exc

        rows = [
            AcSweepRowResult(
                ac=row.ac,
                metrics=row.metrics,
                sample_size=request.n_turns,
            )
            for row in sweep_rows
        ]

        return AcSweepResult(rows=rows, seed=request.seed)
