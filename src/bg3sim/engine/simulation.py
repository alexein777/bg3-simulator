from collections.abc import Iterator, Sequence
from dataclasses import dataclass

from bg3sim.domain.attacks import AttackResult
from bg3sim.domain.defenses import DamageDefenses
from bg3sim.domain.random_source import RandomSource
from bg3sim.domain.saves import SaveBonuses, SaveResult
from bg3sim.domain.turns import TurnBudgetSpec, TurnPlan, TurnResult
from bg3sim.engine.exceptions import SimulationParameterError
from bg3sim.engine.turn import check_turn_inputs, resolve_checked_turn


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

    @property
    def all_saves(self) -> list[SaveResult]:
        """Every saving throw the target made during the simulation, in order."""
        return [s for t in self.turns for s in t.saves]


def simulate_turns(
    rng: RandomSource,
    plan: TurnPlan,
    target_ac: int,
    n_turns: int,
    budget_spec: TurnBudgetSpec = TurnBudgetSpec(),
    defenses: DamageDefenses = DamageDefenses(),
    save_bonuses: SaveBonuses = SaveBonuses(),
) -> TurnsSimResult:
    """
    Resolve ``n_turns`` independent turns of ``plan`` from one RNG stream,
    against a target with ``target_ac``, ``defenses`` (none by default) and
    ``save_bonuses`` (+0 by default).
    """
    return TurnsSimResult(
        turns=list(
            iter_turns(
                rng, plan, target_ac, n_turns, budget_spec, defenses, save_bonuses
            )
        )
    )


def iter_turns(
    rng: RandomSource,
    plan: TurnPlan,
    target_ac: int,
    n_turns: int,
    budget_spec: TurnBudgetSpec = TurnBudgetSpec(),
    defenses: DamageDefenses = DamageDefenses(),
    save_bonuses: SaveBonuses = SaveBonuses(),
) -> Iterator[TurnResult]:
    """
    The turns of ``simulate_turns``, one at a time, so a caller can fold them
    into statistics without keeping them all.

    The inputs are checked now, not on the first ``next()``, and only once:
    each turn is then exactly ``resolve_turn``.
    """
    if n_turns <= 0:
        raise SimulationParameterError('n_turns must be positive')

    check_turn_inputs(plan, target_ac, budget_spec)
    return (
        resolve_checked_turn(rng, plan, target_ac, budget_spec, defenses, save_bonuses)
        for _ in range(n_turns)
    )
