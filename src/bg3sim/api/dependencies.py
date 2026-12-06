from collections.abc import Iterator
from concurrent.futures import Executor

from fastapi import Request

from bg3sim.api.throttle import client_address
from bg3sim.application.services.simulation_service import SimulationService
from bg3sim.domain.turns import TurnPlan
from bg3sim.scenarios.presets import default_turn_plan


def get_simulation_service(request: Request) -> SimulationService:
    """
    A service that sweeps with the app's process pool, if it has one, and
    enforces the app's request limits.
    """
    sweep_executor: Executor | None = request.app.state.sweep_executor
    return SimulationService(
        sweep_executor=sweep_executor, limits=request.app.state.settings.limits
    )


def guard_simulation(request: Request) -> Iterator[None]:
    """
    Admit a simulation request (roadmap L1): count it against its client's
    rate limit, then hold one of the server's simulation slots until the
    response is ready. Raises RateLimitedError (429) or ServerBusyError (503).
    """
    state = request.app.state
    state.rate_limiter.check(client_address(request, state.settings.trusted_proxies))
    with state.gate.slot():
        yield


def get_default_turn_plan() -> TurnPlan:
    return default_turn_plan()
