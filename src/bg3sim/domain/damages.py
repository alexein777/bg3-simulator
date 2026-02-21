from dataclasses import dataclass
from typing import Sequence

from bg3sim.domain.dice import DicePool, PoolRollModifier
from bg3sim.domain.sources import SourceRef


@dataclass(frozen=True, slots=True)
class DamageComponent:
    """
    A single component of damage, e.g. "2d6 fire damage" or "3 slashing damage".
    """

    pool: DicePool
    source: SourceRef
    flat_bonus: int = 0
    damage_type: str = 'untyped'  # TODO: Add Enum later
    dice_modifiers: Sequence[PoolRollModifier] = ()


@dataclass(frozen=True, slots=True)
class DamageProfile:
    """
    A full damage profile, which may consist of multiple components. For example,
    a spell might deal "2d6 fire damage + 1d8 cold damage + 3 force damage".
    """

    components: Sequence[DamageComponent]

    def __post_init__(self) -> None:
        if len(self.components) == 0:
            raise ValueError("DamageProfile must have at least one component")


@dataclass(frozen=True, slots=True)
class DamageContribution:
    source: SourceRef
    damage_type: str
    amount: int


@dataclass(frozen=True, slots=True)
class DamageResult:
    total: int
    contributions: Sequence[DamageContribution]
