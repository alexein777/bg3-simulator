from collections.abc import Sequence
from dataclasses import dataclass

from bg3sim.domain.attacks import AttackResult
from bg3sim.domain.random_source import RandomSource
from bg3sim.domain.turns import TurnBudgetSpec, TurnPlan, TurnResult
from bg3sim.engine.exceptions import SimulationParameterError
from bg3sim.engine.turn import resolve_turn


@dataclass(frozen=True, slots=True)
class TurnsSimResult:
    """All turns of one simulation run, in order. Always holds at least one turn."""

    turns: Sequence[TurnResult]

    def __post_init__(self) -> None:
        object.__setattr__(self, 'turns', tuple(self.turns))

        if not self.turns:
            raise SimulationParameterError('TurnsSimResult requires at least one turn')

    @property
    def damage_per_turn(self) -> list[int]:
        return [t.total_damage for t in self.turns]

    @property
    def all_attacks(self) -> list[AttackResult]:
        """Every attack executed during the simulation, in order."""
        return [a for t in self.turns for a in t.attacks]


def simulate_turns(
    rng: RandomSource,
    plan: TurnPlan,
    target_ac: int,
    n_turns: int,
    budget_spec: TurnBudgetSpec = TurnBudgetSpec(),
) -> TurnsSimResult:
    """Resolve ``n_turns`` independent turns of ``plan`` from one RNG stream."""
    if n_turns <= 0:
        raise SimulationParameterError('n_turns must be positive')

    return TurnsSimResult(
        turns=[
            resolve_turn(
                rng=rng, plan=plan, target_ac=target_ac, budget_spec=budget_spec
            )
            for _ in range(n_turns)
        ]
    )
