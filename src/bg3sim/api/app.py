from fastapi import FastAPI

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


def create_app() -> FastAPI:
    app = FastAPI(title='BG3 Simulator API', version='0.1.0')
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
