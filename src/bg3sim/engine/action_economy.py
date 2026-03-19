from dataclasses import dataclass

from bg3sim.domain.turns import ActionCost, ActionType, TurnBudgetSpec
from bg3sim.engine.exceptions import EngineInvariantError, EngineValidationError


@dataclass(frozen=True, slots=True)
class ActionBudget:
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
        if cost.kind == ActionType.ACTION:
            return self.actions_left >= cost.amount
        if cost.kind == ActionType.BONUS_ACTION:
            return self.bonus_actions_left >= cost.amount
        if cost.kind == ActionType.FREE:
            return True

        raise EngineInvariantError(f'Unknown ActionType: {cost.kind}')

    def pay(self, cost: ActionCost) -> 'ActionBudget':
        if not self.can_pay(cost):
            return self  # let caller decide how to handle
        if cost.kind == ActionType.ACTION:
            return ActionBudget(
                actions_left=self.actions_left - cost.amount,
                bonus_actions_left=self.bonus_actions_left,
            )
        if cost.kind == ActionType.BONUS_ACTION:
            return ActionBudget(
                actions_left=self.actions_left,
                bonus_actions_left=self.bonus_actions_left - cost.amount,
            )
        if cost.kind == ActionType.FREE:
            return self

        raise EngineInvariantError(f'Unknown ActionType: {cost.kind}')
