from collections.abc import Sequence
from dataclasses import dataclass
from typing import Protocol

from bg3sim.domain.turns import TurnResult
from bg3sim.domain.types import HitOutcome


class Predicate(Protocol):
    """
    A condition evaluated against the attacks made so far in a turn, e.g. "if
    you hit with your action, make a bonus attack". Used as ``TurnStep.condition``.
    """

    def satisfied(self, turn_result: TurnResult) -> bool: ...

    def __call__(self, turn_result: TurnResult) -> bool:
        return self.satisfied(turn_result)


@dataclass(frozen=True, slots=True)
class And(Predicate):
    predicates: Sequence[Predicate]

    def __post_init__(self) -> None:
        object.__setattr__(self, 'predicates', tuple(self.predicates))

    def satisfied(self, turn_result: TurnResult) -> bool:
        return all(pred(turn_result) for pred in self.predicates)


@dataclass(frozen=True, slots=True)
class Or(Predicate):
    predicates: Sequence[Predicate]

    def __post_init__(self) -> None:
        object.__setattr__(self, 'predicates', tuple(self.predicates))

    def satisfied(self, turn_result: TurnResult) -> bool:
        return any(pred(turn_result) for pred in self.predicates)


@dataclass(frozen=True, slots=True)
class Not(Predicate):
    predicate: Predicate

    def satisfied(self, turn_result: TurnResult) -> bool:
        return not self.predicate(turn_result)


@dataclass(frozen=True, slots=True)
class HadHit(Predicate):
    """At least one attack this turn hit (including crits)."""

    def satisfied(self, turn_result: TurnResult) -> bool:
        return turn_result.had_hit


@dataclass(frozen=True, slots=True)
class HadCrit(Predicate):
    """At least one attack this turn was a critical hit."""

    def satisfied(self, turn_result: TurnResult) -> bool:
        return turn_result.had_crit


@dataclass(frozen=True, slots=True)
class LastAttackWasCrit(Predicate):
    """The most recent attack this turn was a critical hit."""

    def satisfied(self, turn_result: TurnResult) -> bool:
        last_attack = turn_result.last_attack
        return last_attack is not None and last_attack.hit_outcome == HitOutcome.CRIT
