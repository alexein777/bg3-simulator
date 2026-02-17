from dataclasses import dataclass

from bg3sim.domain.attacks import AttackProfile, AttackResult
from bg3sim.domain.types import HitOutcome
from bg3sim.engine.attack import resolve_attack
from bg3sim.engine.rng import RNG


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
