from dataclasses import dataclass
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
    profile: AttackProfile
    cost: ActionCost


@dataclass(frozen=True, slots=True)
class TurnPlan:
    """
    A declarative plan for what happens in one turn.
    v1: deterministic sequence; no conditional branches/resources yet.
    """

    actions: Sequence[AttackProfile] = ()
    bonus_actions: Sequence[AttackProfile] = ()

    def __post_init__(self) -> None:
        # allow empty sequences, but not None
        if self.actions is None or self.bonus_actions is None:
            raise ValueError('actions/bonus_actions cannot be None')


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
