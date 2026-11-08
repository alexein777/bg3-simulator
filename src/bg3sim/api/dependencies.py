from concurrent.futures import Executor

from fastapi import Request

from bg3sim.application.services.simulation_service import SimulationService
from bg3sim.domain.turns import TurnPlan
from bg3sim.scenarios.presets import default_turn_plan


def get_simulation_service(request: Request) -> SimulationService:
    """A service that sweeps with the app's process pool, if it has one."""
    sweep_executor: Executor | None = request.app.state.sweep_executor
    return SimulationService(sweep_executor=sweep_executor)


def get_default_turn_plan() -> TurnPlan:
    return default_turn_plan()
