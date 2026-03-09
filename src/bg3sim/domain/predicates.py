from dataclasses import dataclass
from typing import Protocol, Sequence

from bg3sim.domain.turns import TurnResult
from bg3sim.domain.types import HitOutcome


class Predicate(Protocol):
    """
    A base class for predicates on turn results.  These are used to specify conditions
    for conditional resources (e.g. "if you hit with your action, you can make a bonus
    attack") and for post-simulation assertions (e.g. "assert that we hit at least
    once in this turn").
    """

    def satisfied(self, turn_result: TurnResult) -> bool: ...

    def __call__(self, turn_result: TurnResult) -> bool:
        return self.satisfied(turn_result)


@dataclass(frozen=True, slots=True)
class And(Predicate):
    predicates: Sequence[Predicate]

    def satisfied(self, turn_result: TurnResult) -> bool:
        return all(pred(turn_result) for pred in self.predicates)


@dataclass(frozen=True, slots=True)
class Or(Predicate):
    predicates: Sequence[Predicate]

    def satisfied(self, turn_result: TurnResult) -> bool:
        return any(pred(turn_result) for pred in self.predicates)


@dataclass(frozen=True, slots=True)
class Not(Predicate):
    predicate: Predicate

    def satisfied(self, turn_result: TurnResult) -> bool:
        return not self.predicate(turn_result)


@dataclass(frozen=True, slots=True)
class HadHit(Predicate):
    def satisfied(self, turn_result: TurnResult) -> bool:
        return turn_result.had_hit


@dataclass(frozen=True, slots=True)
class HadCrit(Predicate):
    def satisfied(self, turn_result: TurnResult) -> bool:
        return turn_result.had_crit


@dataclass(frozen=True, slots=True)
class LastAttackWasCrit(Predicate):
    def satisfied(self, turn_result: TurnResult) -> bool:
        last_attack = turn_result.last_attack
        if last_attack is None:
            return False

        return last_attack.hit_outcome == HitOutcome.CRIT
