from dataclasses import dataclass
from typing import Sequence

from bg3sim.domain.dice import AppliedPoolModifier, DicePool, PoolRollModifier
from bg3sim.domain.sources import SourceRef
from bg3sim.domain.types import DamageType


@dataclass(frozen=True, slots=True)
class DamageComponent:
    """
    A single component of damage, e.g. "2d6 fire damage" or "3 slashing damage".
    """

    pool: DicePool
    source: SourceRef
    flat_bonus: int = 0
    damage_type: DamageType = DamageType.UNTYPED
    applied_modifiers: Sequence[AppliedPoolModifier] = ()

    _dice_modifiers: Sequence[PoolRollModifier] = ()

    def __post_init__(self) -> None:
        object.__setattr__(
            self,
            '_dice_modifiers',
            tuple(m.modifier for m in self.applied_modifiers),
        )

    @property
    def dice_modifiers(self) -> Sequence[PoolRollModifier]:
        return self._dice_modifiers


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
    contributions: Sequence[DamageContribution]
    contributions: Sequence[DamageContribution]
