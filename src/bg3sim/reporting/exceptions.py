class ReportingError(Exception):
    """Base exception for reporting-layer failures."""


class ReportingValidationError(ReportingError, ValueError):
    """Raised when reporting inputs or reporting state are invalid."""


class MathValidationError(ReportingError, ValueError):
    """Raised when mathematical utility input constraints are violated."""
