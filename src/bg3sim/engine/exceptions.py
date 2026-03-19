class EngineError(Exception):
    """Base class for all exceptions raised by the engine."""

    pass


class EngineValidationError(EngineError, ValueError):
    """Raised when engine-level inputs or parameters are invalid."""


class EngineInvariantError(EngineError, RuntimeError):
    """Raised when an internal engine invariant is violated."""


class SimulationParameterError(EngineValidationError):
    """Raised when simulation function parameters are invalid."""


class TurnResolutionInvariantError(EngineInvariantError):
    """Raised when turn resolution reaches an impossible internal state."""
