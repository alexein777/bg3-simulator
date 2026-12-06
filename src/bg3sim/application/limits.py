"""
Caps on what one API request may ask the simulator to do (roadmap L1). They
protect a shared server: the engine itself has no limits, so a notebook can
simulate as many turns as it likes.
"""

from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class RequestLimits:
    """
    The largest run and chart one request may ask for. The defaults cover
    everything the app sends: Precise runs are 100,000 turns, and a chart is
    13–14 ACs at up to 10,000 turns each (decision D9).
    """

    max_turns: int = 100_000
    max_sweep_turns: int = 10_000
    max_sweep_acs: int = 20

    def __post_init__(self) -> None:
        for name in ('max_turns', 'max_sweep_turns', 'max_sweep_acs'):
            if getattr(self, name) < 1:
                raise ValueError(f'{name} must be at least 1')
