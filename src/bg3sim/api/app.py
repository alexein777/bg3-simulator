from os import getenv

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from bg3sim.api.exceptions import register_exception_handlers
from bg3sim.api.routers.health import router as health_router
from bg3sim.api.routers.simulation import router as simulation_router

# Local defaults for Vite development and preview servers.
DEFAULT_CORS_ORIGINS = (
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:4173',
    'http://127.0.0.1:4173',
)


def _resolve_cors_origins() -> list[str]:
    """Comma-separated ``BG3SIM_CORS_ORIGINS`` overrides the local defaults."""
    configured = getenv('BG3SIM_CORS_ORIGINS')
    if configured:
        return [origin.strip() for origin in configured.split(',') if origin.strip()]

    return list(DEFAULT_CORS_ORIGINS)


def create_app() -> FastAPI:
    app = FastAPI(title='BG3 Simulator API', version='0.1.0')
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
