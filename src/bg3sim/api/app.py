import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from bg3sim.api.body_limit import BodySizeLimit
from bg3sim.api.exceptions import register_exception_handlers
from bg3sim.api.result_cache import ResultCache
from bg3sim.api.routers.health import router as health_router
from bg3sim.api.routers.simulation import router as simulation_router
from bg3sim.api.schemas.simulation import (
    AcSweepResponseSchema,
    TurnSimulationResponseSchema,
)
from bg3sim.api.settings import ServerSettings
from bg3sim.api.sweep_pool import SweepPool
from bg3sim.api.throttle import ConcurrencyGate, RateLimiter

# Local defaults for Vite development and preview servers.
DEFAULT_CORS_ORIGINS = (
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:4173',
    'http://127.0.0.1:4173',
)


def _resolve_cors_origins() -> list[str]:
    """Comma-separated ``BG3SIM_CORS_ORIGINS`` overrides the local defaults."""
    configured = os.getenv('BG3SIM_CORS_ORIGINS')
    if configured:
        return [origin.strip() for origin in configured.split(',') if origin.strip()]

    return list(DEFAULT_CORS_ORIGINS)


def _resolve_sweep_workers() -> int:
    """
    ``BG3SIM_WORKERS`` sets how many processes simulate an AC sweep: by default
    one per CPU, and ``1`` keeps sweeps in the server process.
    """
    configured = os.getenv('BG3SIM_WORKERS', '').strip()
    if not configured:
        return os.cpu_count() or 1

    if not configured.isdigit() or int(configured) < 1:
        raise ValueError(
            f'BG3SIM_WORKERS must be a positive integer, got {configured!r}'
        )
    return int(configured)


@asynccontextmanager
async def _sweep_pool_lifespan(app: FastAPI) -> AsyncIterator[None]:
    """
    While the app runs, keep a pool of ``app.state.sweep_workers`` processes in
    ``app.state.sweep_executor`` for AC sweeps. With one worker there is no pool.
    """
    workers: int = app.state.sweep_workers
    if workers == 1:
        yield
        return

    # It starts its workers now, and replaces itself if one dies (SweepPool).
    pool = SweepPool(workers)
    app.state.sweep_executor = pool
    try:
        yield
    finally:
        app.state.sweep_executor = None
        pool.shutdown(cancel_futures=True)


def create_app(
    sweep_workers: int | None = None, settings: ServerSettings | None = None
) -> FastAPI:
    """
    Build the API. ``sweep_workers`` overrides ``BG3SIM_WORKERS``, and
    ``settings`` the other ``BG3SIM_*`` variables (api/settings.py). The sweep
    pool only exists while the app's lifespan runs, as it does under a server
    or a ``with TestClient(app)`` block; otherwise sweeps run in-process.
    """
    app = FastAPI(
        title='BG3 Simulator API', version='0.1.0', lifespan=_sweep_pool_lifespan
    )
    app.state.sweep_workers = (
        _resolve_sweep_workers() if sweep_workers is None else sweep_workers
    )
    app.state.sweep_executor = None
    resolved = settings if settings is not None else ServerSettings.from_env(os.environ)
    app.state.settings = resolved
    app.state.gate = ConcurrencyGate(
        resolved.concurrency_slots(app.state.sweep_workers), resolved.queue_seconds
    )
    app.state.rate_limiter = RateLimiter(resolved.rate_per_minute)
    app.state.turns_cache = ResultCache[TurnSimulationResponseSchema](
        resolved.cache_entries
    )
    app.state.sweep_cache = ResultCache[AcSweepResponseSchema](resolved.cache_entries)
    # Added first, so it runs inside CORS: a 413 still gets the CORS headers.
    app.add_middleware(BodySizeLimit, max_bytes=resolved.max_body_bytes)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=_resolve_cors_origins(),
        allow_credentials=True,
        allow_methods=['*'],
        allow_headers=['*'],
        # So the app, on another origin in development, can read how long to wait.
        expose_headers=['Retry-After'],
    )
    register_exception_handlers(app)
    app.include_router(health_router)
    app.include_router(simulation_router)
    return app


app = create_app()
