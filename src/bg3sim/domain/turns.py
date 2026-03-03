from dataclasses import dataclass, field
from enum import Enum
from typing import Sequence

from bg3sim.domain.attacks import AttackProfile, AttackResult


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
            raise ValueError('amount must be positive')


@dataclass(frozen=True, slots=True)
class TurnStep:
    cost: ActionCost = field(
        default_factory=lambda: ActionCost(ActionType.ACTION, amount=1)
    )
    attack: AttackProfile | None = None
    name: str = ''

    def __post_init__(self) -> None:
        if self.is_attack and self.cost.kind == ActionType.FREE:
            raise ValueError('Attack actions cannot be free')

    @property
    def is_attack(self) -> bool:
        return self.attack is not None


@dataclass(frozen=True, slots=True)
class TurnPlan:
    """
    A declarative plan for what happens in one turn.
    v1: deterministic sequence; no conditional branches/resources yet.
    """

    steps: Sequence[TurnStep] = ()

    def __post_init__(self) -> None:
        if not self.steps:
            raise ValueError('TurnPlan must contain a non-empty sequence of steps')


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


from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class TurnBudgetSpec:
    actions: int = 1
    bonus_actions: int = 1

    def __post_init__(self) -> None:
        if self.actions < 0:
            raise ValueError('Number of actions cannot be negative')

        if self.bonus_actions < 0:
            raise ValueError('Number of bonus actions cannot be negative')
