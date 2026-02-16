from dataclasses import dataclass

from bg3sim.domain.attacks import AttackProfile
from bg3sim.engine.rng import RNG
from bg3sim.engine.simulation import AttackSimSummary, simulate_attacks


@dataclass(frozen=True, slots=True)
class SweepRow:
    ac: int
    mean_damage: float
    hit_rate: float
    crit_rate: float


def sweep_ac(
    *,
    profile: AttackProfile,
    ac_min: int,
    ac_max: int,
    n: int,
    seed: int,
) -> list[SweepRow]:
    rows: list[SweepRow] = []
    rng = RNG(seed=seed)

    for ac in range(ac_min, ac_max + 1):
        summary: AttackSimSummary = simulate_attacks(
            rng=rng, profile=profile, target_ac=ac, n=n
        )
        rows.append(
            SweepRow(
                ac=ac,
                mean_damage=summary.mean_damage,
                hit_rate=summary.hit_rate,
                crit_rate=summary.crit_rate,
            )
        )

    return rows
