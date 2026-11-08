from collections.abc import Sequence
from dataclasses import dataclass

from bg3sim.domain.dice import AppliedPoolModifier, DicePool, PoolRollModifier
from bg3sim.domain.exceptions import InvalidInputError
from bg3sim.domain.sources import SourceRef
from bg3sim.domain.types import DamageType


@dataclass(frozen=True, slots=True)
class DamageComponent:
    """
    A single component of damage, e.g. "2d6 fire damage" or "3 slashing damage".

    ``applied_modifiers`` (e.g. Great Weapon Fighting) apply in order to every
    roll of ``pool``; they require a pool.
    """

    source: SourceRef
    flat_bonus: int = 0
    pool: DicePool | None = None
    damage_type: DamageType = DamageType.UNTYPED
    applied_modifiers: Sequence[AppliedPoolModifier] = ()

    def __post_init__(self) -> None:
        if self.pool is None and self.flat_bonus <= 0:
            raise InvalidInputError(
                'DamageComponent must have either a dice pool or a positive flat bonus'
            )

        object.__setattr__(self, 'applied_modifiers', tuple(self.applied_modifiers))

        if self.pool is None and self.applied_modifiers:
            raise InvalidInputError('Dice modifiers require a dice pool')

    @property
    def dice_modifiers(self) -> tuple[PoolRollModifier, ...]:
        return tuple(m.modifier for m in self.applied_modifiers)


@dataclass(frozen=True, slots=True)
class DamageProfile:
    """
    A full damage profile, which may consist of multiple components. For example,
    a spell might deal "2d6 fire damage + 1d8 cold damage + 3 force damage".
    """

    components: Sequence[DamageComponent]

    def __post_init__(self) -> None:
        object.__setattr__(self, 'components', tuple(self.components))

        if not self.components:
            raise InvalidInputError('DamageProfile must have at least one component')


@dataclass(frozen=True, slots=True)
class DamageContribution:
    source: SourceRef
    damage_type: DamageType
    amount: int


@dataclass(frozen=True, slots=True)
class DamageResult:
    """Damage dealt by one attack, broken down by component."""

    contributions: Sequence[DamageContribution] = ()

    def __post_init__(self) -> None:
        object.__setattr__(self, 'contributions', tuple(self.contributions))

    @property
    def total(self) -> int:
        return sum([c.amount for c in self.contributions])
