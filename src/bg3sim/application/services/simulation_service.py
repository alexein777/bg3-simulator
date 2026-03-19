from dataclasses import dataclass
from statistics import stdev

from bg3sim.application.dto.simulation_requests import (
    AcSweepRequest,
    TurnSimulationRequest,
)
from bg3sim.application.dto.simulation_results import (
    AcSweepResult,
    AcSweepRowResult,
    DamageDistributionStats,
    TurnSimulationResult,
)
from bg3sim.engine.rng import RNG
from bg3sim.engine.simulation import simulate_turns
from bg3sim.reporting.metrics import TurnSimulationMetrics
from bg3sim.scenarios.sweep import sweep_ac


@dataclass(slots=True)
class SimulationService:
    """Application-layer orchestration for simulation use cases."""

    def simulate_turns(self, request: TurnSimulationRequest) -> TurnSimulationResult:
        if request.n_turns <= 0:
            raise ValueError('n_turns must be positive')

        if request.target_ac <= 0:
            raise ValueError('target_ac must be positive')

        rng = RNG(seed=request.seed)
        sim_result = simulate_turns(
            rng=rng,
            plan=request.plan,
            target_ac=request.target_ac,
            n_turns=request.n_turns,
            budget_spec=request.budget_spec,
        )
        metrics = TurnSimulationMetrics(sim_result).calculate()

        damage_per_turn = sim_result.damage_per_turn
        std = stdev(damage_per_turn) if len(damage_per_turn) > 1 else 0.0

        return TurnSimulationResult(
            metrics=metrics,
            distribution=DamageDistributionStats(
                std=std,
                min=float(min(damage_per_turn)),
                max=float(max(damage_per_turn)),
            ),
            sample_size=request.n_turns,
            seed=request.seed,
        )

    def sweep_ac(self, request: AcSweepRequest) -> AcSweepResult:
        if request.n_turns <= 0:
            raise ValueError('n_turns must be positive')

        if not request.ac_values:
            raise ValueError('ac_values cannot be empty')

        rng = RNG(seed=request.seed)
        sweep_rows = sweep_ac(
            rng=rng,
            plan=request.plan,
            ac_range=sorted(request.ac_values),
            n_turns=request.n_turns,
            budget_spec=request.budget_spec,
        )

        rows = [
            AcSweepRowResult(
                ac=row.ac,
                metrics=row.metrics,
                distribution=DamageDistributionStats(
                    min=float(min(row.result.damage_per_turn)),
                    max=float(max(row.result.damage_per_turn)),
                ),
                sample_size=request.n_turns,
            )
            for row in sweep_rows
        ]

        return AcSweepResult(rows=rows, seed=request.seed)
