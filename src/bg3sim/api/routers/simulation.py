from fastapi import APIRouter, Depends, Request

from bg3sim.api.dependencies import (
    get_default_turn_plan,
    get_simulation_service,
    limit_rate,
)
from bg3sim.api.mappers import (
    to_budget_spec,
    to_damage_defenses,
    to_save_bonuses,
    to_turn_plan,
)
from bg3sim.api.result_cache import ResultCache, cache_key, serve
from bg3sim.api.schemas.simulation import (
    AcSweepRequestSchema,
    AcSweepResponseSchema,
    TurnBudgetSpecRequestSchema,
    TurnPlanRequestSchema,
    TurnSimulationRequestSchema,
    TurnSimulationResponseSchema,
)
from bg3sim.application.dto.simulation_requests import (
    AcSweepRequest,
    TurnSimulationRequest,
)
from bg3sim.application.services.simulation_service import SimulationService
from bg3sim.domain.turns import TurnBudgetSpec, TurnPlan

# Every simulation route is rate-limited (L1). A seeded request's answer is
# cached (L2); only a miss takes a simulation slot and simulates.
router = APIRouter(
    prefix='/api/v1/simulations',
    tags=['simulations'],
    dependencies=[Depends(limit_rate)],
)


def _plan_and_budget(
    plan: TurnPlanRequestSchema | None,
    budget_spec: TurnBudgetSpecRequestSchema | None,
    default_plan: TurnPlan,
) -> tuple[TurnPlan, TurnBudgetSpec]:
    """The requested plan and budget, or the default plan and budget."""
    return (
        to_turn_plan(plan) if plan else default_plan,
        to_budget_spec(budget_spec) if budget_spec else TurnBudgetSpec(),
    )


@router.post('/turns', response_model=TurnSimulationResponseSchema)
def simulate_turns(
    request: TurnSimulationRequestSchema,
    http: Request,
    service: SimulationService = Depends(get_simulation_service),
    default_plan: TurnPlan = Depends(get_default_turn_plan),
) -> TurnSimulationResponseSchema:
    """Simulate a turn plan against one AC (the default plan if none is given)."""
    plan, budget_spec = _plan_and_budget(
        request.plan, request.budget_spec, default_plan
    )

    def simulate() -> TurnSimulationResponseSchema:
        result = service.simulate_turns(
            TurnSimulationRequest(
                plan=plan,
                target_ac=request.target_ac,
                n_turns=request.iterations,
                seed=request.seed,
                budget_spec=budget_spec,
                defenses=to_damage_defenses(request.target_defenses),
                save_bonuses=to_save_bonuses(request.target_saves),
            )
        )
        return TurnSimulationResponseSchema.from_application_result(result)

    state = http.app.state
    cache: ResultCache[TurnSimulationResponseSchema] = state.turns_cache
    return serve(cache, cache_key('turns', request), state.gate, simulate)


@router.post('/sweep/ac', response_model=AcSweepResponseSchema)
def simulate_ac_sweep(
    request: AcSweepRequestSchema,
    http: Request,
    service: SimulationService = Depends(get_simulation_service),
    default_plan: TurnPlan = Depends(get_default_turn_plan),
) -> AcSweepResponseSchema:
    """
    Simulate a turn plan (the default plan if none is given) against each AC.

    Each AC is simulated from its own RNG, seeded with ``seed``: a row equals
    ``/turns`` at that AC with the same seed and iterations.
    """
    plan, budget_spec = _plan_and_budget(
        request.plan, request.budget_spec, default_plan
    )

    def simulate() -> AcSweepResponseSchema:
        result = service.sweep_ac(
            AcSweepRequest(
                plan=plan,
                ac_values=request.ac_values,
                n_turns=request.iterations,
                seed=request.seed,
                budget_spec=budget_spec,
                defenses=to_damage_defenses(request.target_defenses),
                save_bonuses=to_save_bonuses(request.target_saves),
            )
        )
        return AcSweepResponseSchema.from_application_result(result)

    state = http.app.state
    cache: ResultCache[AcSweepResponseSchema] = state.sweep_cache
    return serve(cache, cache_key('sweep/ac', request), state.gate, simulate)
