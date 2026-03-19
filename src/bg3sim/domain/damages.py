from dataclasses import dataclass
from typing import Sequence

from bg3sim.domain.dice import AppliedPoolModifier, DicePool, PoolRollModifier
from bg3sim.domain.exceptions import InvalidInputError
from bg3sim.domain.sources import SourceRef
from bg3sim.domain.types import DamageType


@dataclass(frozen=True, slots=True)
class DamageComponent:
    """
    A single component of damage, e.g. "2d6 fire damage" or "3 slashing damage".
    """

    source: SourceRef
    flat_bonus: int = 0
    pool: DicePool | None = None
    damage_type: DamageType = DamageType.UNTYPED
    applied_modifiers: Sequence[AppliedPoolModifier] = ()

    _dice_modifiers: Sequence[PoolRollModifier] = ()

    def __post_init__(self) -> None:
        if self.pool is None and self.flat_bonus <= 0:
            raise InvalidInputError(
                'DamageComponent must have either a dice pool or a positive flat bonus'
            )

        object.__setattr__(
            self,
            '_dice_modifiers',
            tuple(m.modifier for m in self.applied_modifiers),
        )

    @property
    def has_pool(self) -> bool:
        return self.pool is not None

    @property
    def has_flat_bonus(self) -> bool:
        return self.flat_bonus > 0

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
            raise InvalidInputError("DamageProfile must have at least one component")


@dataclass(frozen=True, slots=True)
class DamageContribution:
    source: SourceRef
    damage_type: str
    amount: int


@dataclass(frozen=True, slots=True)
class DamageResult:
    total: int
    contributions: Sequence[DamageContribution]
