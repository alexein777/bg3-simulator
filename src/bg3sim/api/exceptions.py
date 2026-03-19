from fastapi import Request
from fastapi.responses import JSONResponse

from bg3sim.domain.exceptions import InvalidInputError, ValidationError


def invalid_input_exception_handler(
    request: Request, exc: InvalidInputError
) -> JSONResponse:
    _ = request
    return JSONResponse(
        status_code=422,
        content={
            'error': {
                'code': 'invalid_input',
                'message': str(exc),
            }
        },
    )


def validation_exception_handler(
    request: Request, exc: ValidationError
) -> JSONResponse:
    _ = request
    return JSONResponse(
        status_code=422,
        content={
            'error': {
                'code': 'validation_error',
                'message': str(exc),
            }
        },
    )
