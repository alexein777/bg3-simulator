from dataclasses import dataclass
from typing import Sequence

from bg3sim.domain.attacks import AttackProfile, AttackResult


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
        return sum(a.damage_result.total for a in self.attacks)
