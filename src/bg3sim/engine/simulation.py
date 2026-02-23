from dataclasses import dataclass
from typing import Sequence

from bg3sim.domain.attacks import AttackProfile, AttackResult
from bg3sim.domain.turns import TurnPlan, TurnResult
from bg3sim.domain.types import HitOutcome
from bg3sim.engine.attack import resolve_attack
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
        raise ValueError('Number of attacks must be a positive integer')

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

    @property
    def damage_per_turn(self) -> list[int]:
        return [t.total_damage for t in self.turns]

    @property
    def mean_damage(self) -> float:
        dpt = self.damage_per_turn
        return sum(dpt) / len(dpt) if dpt else 0.0

    @property
    def max_damage(self) -> int:
        dpt = self.damage_per_turn
        return max(dpt) if dpt else 0

    @property
    def total_attacks(self) -> int:
        return sum(len(t.attacks) for t in self.turns)

    @property
    def hit_rate(self) -> float:
        total_hits = sum(
            1
            for t in self.turns
            for a in t.attacks
            if a.hit_outcome in (HitOutcome.HIT, HitOutcome.CRIT)
        )
        return total_hits / self.total_attacks if self.total_attacks > 0 else 0.0

    @property
    def crit_rate(self) -> float:
        total_crits = sum(
            1 for t in self.turns for a in t.attacks if a.hit_outcome == HitOutcome.CRIT
        )
        return total_crits / self.total_attacks if self.total_attacks > 0 else 0.0

    @property
    def miss_rate(self) -> float:
        total_misses = sum(
            1 for t in self.turns for a in t.attacks if a.hit_outcome == HitOutcome.MISS
        )
        return total_misses / self.total_attacks if self.total_attacks > 0 else 0.0

    @property
    def nat1_rate(self) -> float:
        total_nat1 = sum(
            1
            for t in self.turns
            for a in t.attacks
            if a.attack_roll_result.natural_roll == 1
        )
        return total_nat1 / self.total_attacks if self.total_attacks > 0 else 0.0

    @property
    def nat20_rate(self) -> float:
        total_nat20 = sum(
            1
            for t in self.turns
            for a in t.attacks
            if a.attack_roll_result.natural_roll == 20
        )
        return total_nat20 / self.total_attacks if self.total_attacks > 0 else 0.0


def simulate_turns(
    rng: RNG, plan: TurnPlan, target_ac: int, n_turns: int
) -> TurnsSimResult:
    if n_turns <= 0:
        raise ValueError('n_turns must be positive')

    turn_results: list[TurnResult] = []
    for _ in range(n_turns):
        turn_res = resolve_turn(rng=rng, plan=plan, target_ac=target_ac)
        turn_results.append(turn_res)

    return TurnsSimResult(turns=turn_results)
