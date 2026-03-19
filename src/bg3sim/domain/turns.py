from dataclasses import dataclass, field
from enum import Enum
from typing import Sequence

from bg3sim.domain.attacks import AttackProfile, AttackResult
from bg3sim.domain.exceptions import InvalidInputError
from bg3sim.domain.types import HitOutcome


class ActionType(Enum):
    ACTION = 'action'
    BONUS_ACTION = 'bonus_action'
    FREE = 'free'


@dataclass(frozen=True, slots=True)
class ActionCost:
    kind: ActionType
    amount: int = 1

    def __post_init__(self) -> None:
        if self.amount <= 0:
            raise InvalidInputError('amount must be positive')


@dataclass(frozen=True, slots=True)
class TurnResult:
    """
    One simulated turn: list of executed attacks (actions + bonus actions),
    with full damage breakdown per attack.
    """

    attacks: Sequence[AttackResult]

    @property
    def total_damage(self) -> int:
        return sum(a.total_damage for a in self.attacks)

    @property
    def last_attack(self) -> AttackResult | None:
        return self.attacks[-1] if self.attacks else None

    @property
    def had_hit(self) -> bool:
        outcomes = [a.hit_outcome for a in self.attacks]
        return any(o in (HitOutcome.HIT, HitOutcome.CRIT) for o in outcomes)

    @property
    def had_crit(self) -> bool:
        outcomes = [a.hit_outcome for a in self.attacks]
        return any(o == HitOutcome.CRIT for o in outcomes)


@dataclass(frozen=True, slots=True)
class TurnStep:
    cost: ActionCost = field(
        default_factory=lambda: ActionCost(ActionType.ACTION, amount=1)
    )
    attack: AttackProfile | None = None
    condition: object | None = None  # object to avoid circular import with Predicate
    name: str = ''

    def __post_init__(self) -> None:
        if self.is_attack and self.cost.kind == ActionType.FREE:
            raise InvalidInputError('Attack actions cannot be free')

        if self.condition is not None and not hasattr(self.condition, 'satisfied'):
            raise InvalidInputError(
                'Condition must have a satisfied() method that takes a TurnResult '
                'parameter and returns a boolean'
            )

    @property
    def is_attack(self) -> bool:
        return self.attack is not None

    @property
    def is_conditional(self) -> bool:
        return self.condition is not None

    def satisfied(self, turn_result: TurnResult) -> bool:
        if not self.is_conditional:
            return True

        return self.condition.satisfied(turn_result)


@dataclass(frozen=True, slots=True)
class TurnPlan:
    """
    A declarative plan for what happens in one turn.
    v1: deterministic sequence; no conditional branches/resources yet.
    """

    steps: Sequence[TurnStep] = ()

    def __post_init__(self) -> None:
        if not self.steps:
            raise InvalidInputError(
                'TurnPlan must contain a non-empty sequence of steps'
            )


@dataclass(frozen=True, slots=True)
class TurnBudgetSpec:
    actions: int = 1
    bonus_actions: int = 1

    def __post_init__(self) -> None:
        if self.actions < 0:
            raise InvalidInputError('Number of actions cannot be negative')

        if self.bonus_actions < 0:
            raise InvalidInputError('Number of bonus actions cannot be negative')
