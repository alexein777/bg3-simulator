class ApplicationError(Exception):
    """Base exception for application-layer failures."""


class UseCaseValidationError(ApplicationError, ValueError):
    """Raised when a use-case request fails basic validation."""


class UseCaseExecutionError(ApplicationError):
    """Raised when a use-case cannot be executed successfully."""
