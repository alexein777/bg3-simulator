from bg3sim.application.services.simulation_service import SimulationService
from bg3sim.domain.turns import TurnPlan
from bg3sim.scenarios.presets import default_turn_plan


def get_simulation_service() -> SimulationService:
    return SimulationService()


def get_default_turn_plan() -> TurnPlan:
    return default_turn_plan()
