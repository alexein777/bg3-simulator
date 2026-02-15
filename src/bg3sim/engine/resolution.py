from bg3sim.engine.rng import RNG
from bg3sim.domain.d20 import D20TestSpec
from bg3sim.engine.rolls import roll_d20_test
from bg3sim.domain.types import HitOutcome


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
    
    # Nat 20 (or crit_min) always hits and is a crit
    if roll >= crit_min:
        return HitOutcome.CRIT
    
    # Otherwise, compare to target AC
    if roll + attack_bonus >= target_ac:
        return HitOutcome.HIT
    
    # Total roll is less than target AC, it's a miss
    return HitOutcome.MISS