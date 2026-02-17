from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.types import HitOutcome
from bg3sim.engine.rng import RNG
from bg3sim.engine.rolls import roll_d20_test


def resolve_attack_roll(
    rng: RNG,
    spec: D20TestSpec,
    attack_bonus: int,
    target_ac: int,
    crit_min: int = 20,
) -> HitOutcome:
    roll = roll_d20_test(rng=rng, spec=spec)

    # Nat 1 always misses
    if roll == 1:
        return HitOutcome.MISS

    # Nat 20 always crits
    if roll == 20:
        return HitOutcome.CRIT

    # Check if the attack hits
    hit = (roll + attack_bonus) >= target_ac
    if not hit:
        return HitOutcome.MISS

    # Check if the attack crits
    if roll >= crit_min:
        return HitOutcome.CRIT

    return HitOutcome.HIT
