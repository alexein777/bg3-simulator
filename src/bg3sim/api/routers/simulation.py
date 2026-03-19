from fastapi import APIRouter, Depends

from bg3sim.api.dependencies import get_default_turn_plan, get_simulation_service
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
from bg3sim.domain.turns import TurnPlan

router = APIRouter(prefix='/api/v1/simulations', tags=['simulations'])


@router.post('/turns', response_model=TurnSimulationResponseSchema)
def simulate_turns(
    request: TurnSimulationRequestSchema,
    service: SimulationService = Depends(get_simulation_service),
    plan: TurnPlan = Depends(get_default_turn_plan),
) -> TurnSimulationResponseSchema:
    result = service.simulate_turns(
        TurnSimulationRequest(
            plan=plan,
            target_ac=request.target_ac,
            n_turns=request.iterations,
            seed=request.seed,
        )
    )
    return TurnSimulationResponseSchema.from_application_result(result)


@router.post('/sweep/ac', response_model=AcSweepResponseSchema)
def simulate_ac_sweep(
    request: AcSweepRequestSchema,
    service: SimulationService = Depends(get_simulation_service),
    plan: TurnPlan = Depends(get_default_turn_plan),
) -> AcSweepResponseSchema:
    result = service.sweep_ac(
        AcSweepRequest(
            plan=plan,
            ac_values=request.ac_values,
            n_turns=request.iterations,
            seed=request.seed,
        )
    )
    return AcSweepResponseSchema.from_application_result(result)
