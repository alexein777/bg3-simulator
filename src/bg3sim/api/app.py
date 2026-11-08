import os
from collections.abc import AsyncIterator
from concurrent.futures import ProcessPoolExecutor
from contextlib import asynccontextmanager
from multiprocessing import get_context

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from bg3sim.api.exceptions import register_exception_handlers
from bg3sim.api.routers.health import router as health_router
from bg3sim.api.routers.simulation import router as simulation_router
from bg3sim.scenarios.sweep import prepare_worker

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

    # Spawn, not fork: forking a threaded server is unsafe.
    pool = ProcessPoolExecutor(max_workers=workers, mp_context=get_context('spawn'))
    # Start every worker now, so the first sweep doesn't wait for imports.
    for _ in range(workers):
        pool.submit(prepare_worker)
    app.state.sweep_executor = pool
    try:
        yield
    finally:
        app.state.sweep_executor = None
        pool.shutdown(cancel_futures=True)


def create_app(sweep_workers: int | None = None) -> FastAPI:
    """
    Build the API. ``sweep_workers`` overrides ``BG3SIM_WORKERS``. The sweep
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
    app.add_middleware(
        CORSMiddleware,
        allow_origins=_resolve_cors_origins(),
        allow_credentials=True,
        allow_methods=['*'],
        allow_headers=['*'],
    )
    register_exception_handlers(app)
    app.include_router(health_router)
    app.include_router(simulation_router)
    return app


app = create_app()
