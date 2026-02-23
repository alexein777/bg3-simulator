from dataclasses import dataclass
from typing import Sequence

from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.damages import DamageProfile, DamageResult
from bg3sim.domain.dice import DicePool
from bg3sim.domain.sources import SourceRef
from bg3sim.domain.types import HitOutcome


@dataclass(frozen=True, slots=True)
class AttackBonusComponent:
    source: SourceRef
    flat: int = 0
    pool: DicePool | None = None

    def __post_init__(self) -> None:
        if self.pool is None and self.flat == 0:
            raise ValueError(
                'AttackBonusComponent must have dice or non-zero flat bonus'
            )

    @property
    def has_flat(self) -> bool:
        return self.flat != 0

    @property
    def has_pool(self) -> bool:
        return self.pool is not None

    # mirror the API on DamageComponent; unused today but nice for symmetry
    @property
    def apply_modifiers(self) -> bool:
        return False


@dataclass(frozen=True, slots=True)
class AttackBonus:
    components: Sequence[AttackBonusComponent]

    def __post_init__(self) -> None:
        if len(self.components) == 0:
            raise ValueError('AttackBonus must have at least one component')

    @classmethod
    def flat(cls, value: int, source: SourceRef) -> 'AttackBonus':
        component = AttackBonusComponent(source=source, flat=value)
        return cls(components=(component,))

    @classmethod
    def pool(cls, pool: DicePool, source: SourceRef) -> 'AttackBonus':
        component = AttackBonusComponent(source=source, pool=pool)
        return cls(components=(component,))


@dataclass(frozen=True, slots=True)
class AttackProfile:
    """
    Describes a single attack:
      - how to roll the d20 test (adv/dis + halfling luck)
      - the attack bonus
      - crit range
      - what damage to roll on HIT/CRIT
    """

    name: str
    attack_bonus: AttackBonus
    damage: DamageProfile
    spec: D20TestSpec = D20TestSpec()
    crit_min: int = 20

    def __post_init__(self) -> None:
        if not (1 <= self.crit_min <= 20):
            raise ValueError('crit_min must be in [1, 20]')


@dataclass(frozen=True, slots=True)
class AttackBonusRollContribution:
    source: SourceRef
    amount: int


@dataclass(frozen=True, slots=True)
class AttackBonusRollResult:
    total: int
    contributions: Sequence[AttackBonusRollContribution]


@dataclass(frozen=True, slots=True)
class AttackRollResult:
    natural_roll: int
    bonus_result: AttackBonusRollResult
    hit_outcome: HitOutcome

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
