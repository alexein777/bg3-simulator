class ApplicationError(Exception):
    """Base exception for application-layer failures."""


class UseCaseValidationError(ApplicationError, ValueError):
    """Raised when a use-case request fails basic validation."""


class UseCaseExecutionError(ApplicationError):
    """Raised when a use-case cannot be executed successfully."""


class UseCaseUnavailableError(ApplicationError):
    """
    Raised when a use case can't run right now but should work if retried, e.g.
    after a crashed worker process was replaced. ``retry_after`` is in seconds.
    """

    retry_after: int = 1
