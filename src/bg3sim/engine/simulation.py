from dataclasses import dataclass
from typing import Sequence

from bg3sim.domain.attacks import AttackProfile, AttackResult
from bg3sim.domain.turns import TurnBudgetSpec, TurnPlan, TurnResult
from bg3sim.domain.types import HitOutcome
from bg3sim.engine.attack import resolve_attack
from bg3sim.engine.exceptions import SimulationParameterError
from bg3sim.engine.rng import RNG
from bg3sim.engine.turn import resolve_turn


@dataclass(frozen=True, slots=True)
class AttackSimSummary:
    n: int
    total_damage: int
    mean_damage: float
    hit_rate: float
    crit_rate: float


def simulate_attacks(
    rng: RNG,
    profile: AttackProfile,
    target_ac: int,
    n: int,
) -> AttackSimSummary:
    if n <= 0:
        raise SimulationParameterError('Number of attacks must be a positive integer')

    total_damage = 0
    hits = 0
    crits = 0

    for _ in range(n):
        result = resolve_attack(rng, profile=profile, target_ac=target_ac)
        total_damage += result.damage_result.total

        if result.hit_outcome in (HitOutcome.HIT, HitOutcome.CRIT):
            hits += 1
        if result.hit_outcome == HitOutcome.CRIT:
            crits += 1

    mean_damage = total_damage / n
    hit_rate = hits / n
    crit_rate = crits / n

    return AttackSimSummary(
        n=n,
        total_damage=total_damage,
        mean_damage=mean_damage,
        hit_rate=hit_rate,
        crit_rate=crit_rate,
    )


@dataclass(frozen=True, slots=True)
class TurnsSimResult:
    turns: Sequence[TurnResult]

    def __post_init__(self) -> None:
        # guard against nonsensical results, callers should always have at
        # least one turn; this makes downstream reporting logic simpler.
        if not self.turns:
            raise SimulationParameterError('TurnsSimResult requires at least one turn')

    @property
    def damage_per_turn(self) -> list[int]:
        return [t.total_damage for t in self.turns]

    @property
    def all_attacks(self) -> list[AttackResult]:
        """Flatten every attack executed during the simulation."""
        return [a for t in self.turns for a in t.attacks]


def simulate_turns(
    rng: RNG,
    plan: TurnPlan,
    target_ac: int,
    n_turns: int,
    budget_spec: TurnBudgetSpec = TurnBudgetSpec(),
) -> TurnsSimResult:
    if n_turns <= 0:
        raise SimulationParameterError('n_turns must be positive')

    turn_results: list[TurnResult] = []
    for _ in range(n_turns):
        turn_res = resolve_turn(
            rng=rng, plan=plan, target_ac=target_ac, budget_spec=budget_spec
        )
        turn_results.append(turn_res)

    return TurnsSimResult(turns=turn_results)
