from collections.abc import Sequence
from dataclasses import dataclass

from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.damages import DamageComponent, DamageProfile, DamageResult
from bg3sim.domain.dice import DicePool
from bg3sim.domain.exceptions import InvalidInputError
from bg3sim.domain.sources import SourceRef
from bg3sim.domain.types import HitOutcome


@dataclass(frozen=True, slots=True)
class AttackBonusComponent:
    """One attack-roll bonus: a flat value (may be negative), dice, or both."""

    source: SourceRef
    flat: int = 0
    pool: DicePool | None = None

    def __post_init__(self) -> None:
        if self.pool is None and self.flat == 0:
            raise InvalidInputError(
                'AttackBonusComponent must have dice or non-zero flat bonus'
            )


@dataclass(frozen=True, slots=True)
class AttackBonus:
    components: Sequence[AttackBonusComponent]

    def __post_init__(self) -> None:
        object.__setattr__(self, 'components', tuple(self.components))

        if not self.components:
            raise InvalidInputError('AttackBonus must have at least one component')

    @classmethod
    def flat(cls, value: int, source: SourceRef) -> 'AttackBonus':
        return cls(components=(AttackBonusComponent(source=source, flat=value),))

    @classmethod
    def pool(cls, pool: DicePool, source: SourceRef) -> 'AttackBonus':
        return cls(components=(AttackBonusComponent(source=source, pool=pool),))


@dataclass(frozen=True, slots=True)
class AttackProfile:
    """
    Describes a single attack:
      - how to roll the d20 test (adv/dis + halfling luck)
      - the attack bonus
      - crit range (a natural roll >= crit_min crits)
      - what damage to roll on HIT/CRIT
      - once-per-turn damage it can deliver, e.g. Sneak Attack: added to the
        first attack per turn that hits among the attacks listing it. A rider
        is identified by its source, so attacks listing the same source share
        one use per turn.
    """

    name: str
    attack_bonus: AttackBonus
    damage: DamageProfile
    spec: D20TestSpec = D20TestSpec()
    crit_min: int = 20
    once_per_turn_damage: Sequence[DamageComponent] = ()

    def __post_init__(self) -> None:
        if not (1 <= self.crit_min <= 20):
            raise InvalidInputError('crit_min must be in [1, 20]')

        object.__setattr__(
            self, 'once_per_turn_damage', tuple(self.once_per_turn_damage)
        )
        if len(self.once_per_turn_sources) != len(self.once_per_turn_damage):
            raise InvalidInputError('once_per_turn_damage sources must be unique')

    @property
    def once_per_turn_sources(self) -> frozenset[SourceRef]:
        return frozenset(c.source for c in self.once_per_turn_damage)


@dataclass(frozen=True, slots=True)
class AttackBonusRollContribution:
    source: SourceRef
    amount: int


@dataclass(frozen=True, slots=True)
class AttackBonusRollResult:
    """The rolled attack bonus, broken down by component."""

    contributions: Sequence[AttackBonusRollContribution] = ()

    def __post_init__(self) -> None:
        object.__setattr__(self, 'contributions', tuple(self.contributions))

    @property
    def total(self) -> int:
        return sum([c.amount for c in self.contributions])


@dataclass(frozen=True, slots=True)
class AttackRollResult:
    natural_roll: int
    bonus_result: AttackBonusRollResult
    hit_outcome: HitOutcome

    def __post_init__(self) -> None:
        if not (1 <= self.natural_roll <= 20):
            raise InvalidInputError('natural_roll must be in [1, 20]')

    @property
    def total(self) -> int:
        return self.natural_roll + self.bonus_result.total


@dataclass(frozen=True, slots=True)
class AttackResult:
    """
    The result of an attack roll, including the hit outcome and damage dealt.
    """

    attack_roll_result: AttackRollResult
    damage_result: DamageResult

    @property
    def hit_outcome(self) -> HitOutcome:
        return self.attack_roll_result.hit_outcome

    @property
    def total_damage(self) -> int:
        return self.damage_result.total
