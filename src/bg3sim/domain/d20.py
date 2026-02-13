from dataclasses import dataclass

from bg3sim.domain.types import RollMode


@dataclass(frozen=True, slots=True)
class D20TestSpec:
    """
    A standard d20 test specification, which includes the mode of the roll 
    and whether halfling luck applies.
    """
    mode: RollMode = RollMode.NORMAL
    halfling_luck: bool = False
