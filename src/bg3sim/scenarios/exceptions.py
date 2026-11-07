class ScenarioError(Exception):
    """Base exception for all scenario-layer failures."""


class ScenarioValidationError(ScenarioError, ValueError):
    """Raised when scenario inputs are invalid."""


class ScenarioLookupError(ScenarioError, ValueError):
    """Raised when a scenario lookup request cannot be satisfied."""
