from os import getenv

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from bg3sim.api.exceptions import (
    invalid_input_exception_handler,
    use_case_execution_exception_handler,
    use_case_validation_exception_handler,
    validation_exception_handler,
)
from bg3sim.api.routers.health import router as health_router
from bg3sim.api.routers.simulation import router as simulation_router
from bg3sim.application.exceptions import UseCaseExecutionError, UseCaseValidationError
from bg3sim.domain.exceptions import InvalidInputError, ValidationError


def _resolve_cors_origins() -> list[str]:
    configured = getenv('BG3SIM_CORS_ORIGINS')
    if configured:
        return [origin.strip() for origin in configured.split(',') if origin.strip()]

    # Local defaults for Vite development and preview servers.
    return [
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:4173',
        'http://127.0.0.1:4173',
    ]


def create_app() -> FastAPI:
    app = FastAPI(title='BG3 Simulator API', version='0.1.0')
    app.add_middleware(
        CORSMiddleware,
        allow_origins=_resolve_cors_origins(),
        allow_credentials=True,
        allow_methods=['*'],
        allow_headers=['*'],
    )
    app.add_exception_handler(
        UseCaseValidationError, use_case_validation_exception_handler
    )
    app.add_exception_handler(
        UseCaseExecutionError, use_case_execution_exception_handler
    )
    app.add_exception_handler(InvalidInputError, invalid_input_exception_handler)
    app.add_exception_handler(ValidationError, validation_exception_handler)
    app.include_router(health_router)
    app.include_router(simulation_router)
    return app


app = create_app()
