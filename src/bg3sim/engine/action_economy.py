from dataclasses import dataclass
from typing import assert_never

from bg3sim.domain.turns import ActionCost, ActionType, TurnBudgetSpec
from bg3sim.engine.exceptions import EngineInvariantError, EngineValidationError


@dataclass(frozen=True, slots=True)
class ActionBudget:
    """Action economy remaining during a turn. Paying returns a new budget."""

    actions_left: int
    bonus_actions_left: int

    def __post_init__(self) -> None:
        if self.actions_left < 0:
            raise EngineValidationError(
                'Remaining number of actions cannot be negative'
            )

        if self.bonus_actions_left < 0:
            raise EngineValidationError(
                'Remaining number of bonus actions cannot be negative'
            )

    @classmethod
    def from_spec(cls, spec: TurnBudgetSpec) -> 'ActionBudget':
        return cls(actions_left=spec.actions, bonus_actions_left=spec.bonus_actions)

    def can_pay(self, cost: ActionCost) -> bool:
        match cost.kind:
            case ActionType.ACTION:
                return self.actions_left >= cost.amount
            case ActionType.BONUS_ACTION:
                return self.bonus_actions_left >= cost.amount
            case ActionType.FREE:
                return True
            case _:
                assert_never(cost.kind)

    def pay(self, cost: ActionCost) -> 'ActionBudget':
        """Return the budget left after paying ``cost``; callers check can_pay first."""
        if not self.can_pay(cost):
            raise EngineInvariantError(
                f'Cannot pay {cost.amount} {cost.kind.value}: '
                f'{self.actions_left} action(s) and '
                f'{self.bonus_actions_left} bonus action(s) left'
            )

        # Direct construction: dataclasses.replace is slow in the turn loop.
        match cost.kind:
            case ActionType.ACTION:
                return ActionBudget(
                    self.actions_left - cost.amount, self.bonus_actions_left
                )
            case ActionType.BONUS_ACTION:
                return ActionBudget(
                    self.actions_left, self.bonus_actions_left - cost.amount
                )
            case ActionType.FREE:
                return self
            case _:
                assert_never(cost.kind)
