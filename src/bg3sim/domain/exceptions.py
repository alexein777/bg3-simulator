class DomainError(Exception):
    """Base exception for all domain-related errors."""


class ValidationError(DomainError, ValueError):
    """Domain-level validation error for cross-object semantic checks."""


class TurnPlanValidationError(ValidationError):
    """Raised when turn plan constraints do not match available turn budget."""


class InvalidInputError(DomainError, ValueError):
    """Raised for invalid data when constructing domain components."""

    pass
