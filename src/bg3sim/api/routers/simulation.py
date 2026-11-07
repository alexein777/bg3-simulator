from fastapi import APIRouter, Depends

from bg3sim.api.dependencies import get_default_turn_plan, get_simulation_service
from bg3sim.api.mappers import to_budget_spec, to_turn_plan
from bg3sim.api.schemas.simulation import (
    AcSweepRequestSchema,
    AcSweepResponseSchema,
    TurnSimulationRequestSchema,
    TurnSimulationResponseSchema,
)
from bg3sim.application.dto.simulation_requests import (
    AcSweepRequest,
    TurnSimulationRequest,
)
from bg3sim.application.services.simulation_service import SimulationService
from bg3sim.domain.turns import TurnBudgetSpec, TurnPlan

router = APIRouter(prefix='/api/v1/simulations', tags=['simulations'])


@router.post('/turns', response_model=TurnSimulationResponseSchema)
def simulate_turns(
    request: TurnSimulationRequestSchema,
    service: SimulationService = Depends(get_simulation_service),
    default_plan: TurnPlan = Depends(get_default_turn_plan),
) -> TurnSimulationResponseSchema:
    """Simulate a turn plan against one AC (the default plan if none is given)."""
    result = service.simulate_turns(
        TurnSimulationRequest(
            plan=to_turn_plan(request.plan) if request.plan else default_plan,
            target_ac=request.target_ac,
            n_turns=request.iterations,
            seed=request.seed,
            budget_spec=(
                to_budget_spec(request.budget_spec)
                if request.budget_spec
                else TurnBudgetSpec()
            ),
        )
    )
    return TurnSimulationResponseSchema.from_application_result(result)


@router.post('/sweep/ac', response_model=AcSweepResponseSchema)
def simulate_ac_sweep(
    request: AcSweepRequestSchema,
    service: SimulationService = Depends(get_simulation_service),
    plan: TurnPlan = Depends(get_default_turn_plan),
) -> AcSweepResponseSchema:
    """Simulate the default turn plan against each requested AC."""
    result = service.sweep_ac(
        AcSweepRequest(
            plan=plan,
            ac_values=request.ac_values,
            n_turns=request.iterations,
            seed=request.seed,
        )
    )
    return AcSweepResponseSchema.from_application_result(result)
