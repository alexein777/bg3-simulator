from collections.abc import Sequence
from dataclasses import dataclass, field
from enum import Enum
from typing import TYPE_CHECKING

from bg3sim.domain.attacks import AttackProfile, AttackResult
from bg3sim.domain.exceptions import InvalidInputError
from bg3sim.domain.saves import SaveProfile, SaveResult
from bg3sim.domain.types import HitOutcome

if TYPE_CHECKING:
    # predicates.py depends on TurnResult, so import it for typing only.
    from bg3sim.domain.predicates import Predicate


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
    One simulated turn: the attacks executed (in order) and the saving throws
    the target made (in order), each with its full damage breakdown. Hits,
    crits and the last attack are about attack rolls only.
    """

    attacks: Sequence[AttackResult] = ()
    saves: Sequence[SaveResult] = ()

    def __post_init__(self) -> None:
        object.__setattr__(self, 'attacks', tuple(self.attacks))
        object.__setattr__(self, 'saves', tuple(self.saves))

    @property
    def total_damage(self) -> int:
        return sum([a.total_damage for a in self.attacks]) + sum(
            [s.total_damage for s in self.saves]
        )

    @property
    def last_attack(self) -> AttackResult | None:
        return self.attacks[-1] if self.attacks else None

    @property
    def had_hit(self) -> bool:
        return any(
            a.hit_outcome in (HitOutcome.HIT, HitOutcome.CRIT) for a in self.attacks
        )

    @property
    def had_crit(self) -> bool:
        return any(a.hit_outcome == HitOutcome.CRIT for a in self.attacks)


@dataclass(frozen=True, slots=True)
class TurnStep:
    """
    One step of a turn plan. A step with a ``condition`` is optional: it runs
    only if the condition holds for the attacks made so far this turn and the
    remaining budget can pay for it.

    ``attack_count`` is how many attack rolls the step makes with ``attack``,
    each a separate attack, for one ``cost``: e.g. Eldritch Blast's beams or
    Scorching Ray's rays.

    A step with a ``save`` makes the target roll one saving throw instead, e.g.
    Fireball. A step makes attack rolls or forces a save, not both.
    """

    cost: ActionCost = field(default_factory=lambda: ActionCost(ActionType.ACTION))
    attack: AttackProfile | None = None
    condition: 'Predicate | None' = None
    name: str = ''
    attack_count: int = 1
    save: SaveProfile | None = None

    def __post_init__(self) -> None:
        if self.is_attack and self.cost.kind == ActionType.FREE:
            raise InvalidInputError('Attack actions cannot be free')
        if self.attack is not None and self.save is not None:
            raise InvalidInputError(
                'A step makes attack rolls or forces a save, not both'
            )
        if self.attack_count < 1:
            raise InvalidInputError('attack_count must be at least 1')
        if self.attack_count > 1 and self.attack is None:
            raise InvalidInputError('attack_count above 1 needs an attack')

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
        if self.condition is None:
            return True

        return self.condition.satisfied(turn_result)


@dataclass(frozen=True, slots=True)
class TurnPlan:
    """
    A declarative plan for one turn: steps execute in order. Unconditional steps
    always run (and must fit the budget); conditional steps run only when their
    condition holds and the budget allows.
    """

    steps: Sequence[TurnStep]

    def __post_init__(self) -> None:
        object.__setattr__(self, 'steps', tuple(self.steps))

        if not self.steps:
            raise InvalidInputError(
                'TurnPlan must contain a non-empty sequence of steps'
            )


@dataclass(frozen=True, slots=True)
class TurnBudgetSpec:
    """Action economy available in one turn."""

    actions: int = 1
    bonus_actions: int = 1

    def __post_init__(self) -> None:
        if self.actions < 0:
            raise InvalidInputError('Number of actions cannot be negative')

        if self.bonus_actions < 0:
            raise InvalidInputError('Number of bonus actions cannot be negative')
