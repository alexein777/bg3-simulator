from collections.abc import Callable

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from bg3sim.api.throttle import RateLimitedError, ServerBusyError
from bg3sim.application.exceptions import (
    UseCaseExecutionError,
    UseCaseUnavailableError,
    UseCaseValidationError,
)
from bg3sim.domain.exceptions import InvalidInputError, ValidationError

# Exception type -> (HTTP status, error code). Lookup follows the exception MRO,
# so subclasses (e.g. TurnPlanValidationError) use their base's mapping.
ERROR_RESPONSES: dict[type[Exception], tuple[int, str]] = {
    InvalidInputError: (422, 'invalid_input'),
    ValidationError: (422, 'validation_error'),
    UseCaseValidationError: (422, 'use_case_validation_error'),
    UseCaseExecutionError: (500, 'use_case_execution_error'),
    UseCaseUnavailableError: (503, 'service_unavailable'),
    RateLimitedError: (429, 'rate_limited'),
    ServerBusyError: (503, 'server_busy'),
}


def register_exception_handlers(app: FastAPI) -> None:
    """Render mapped exceptions as ``{"error": {"code": ..., "message": ...}}``."""
    for exc_type, (status_code, code) in ERROR_RESPONSES.items():
        app.add_exception_handler(exc_type, _error_handler(status_code, code))


def _error_handler(
    status_code: int, code: str
) -> Callable[[Request, Exception], JSONResponse]:
    def handle(request: Request, exc: Exception) -> JSONResponse:
        # Errors worth retrying say when, in whole seconds (429 and 503).
        retry_after: int | None = getattr(exc, 'retry_after', None)
        return JSONResponse(
            status_code=status_code,
            content={'error': {'code': code, 'message': str(exc)}},
            headers={'Retry-After': str(retry_after)} if retry_after else None,
        )

    return handle
