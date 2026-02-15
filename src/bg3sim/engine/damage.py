from bg3sim.engine.rng import RNG
from bg3sim.domain.damage import DamageProfile
from bg3sim.domain.types import HitOutcome


def roll_damage(rng: RNG, profile: DamageProfile, hit_outcome: HitOutcome) -> int:
    """
    Roll total damage for a given outcome.

    Policy (BG3-like):
      - MISS: 0
      - HIT: roll each component once
      - CRIT: roll each component's dice pool twice, add flat once
    """

    if hit_outcome == HitOutcome.MISS:
        return 0
    
    total = 0
    for component in profile.components:
        total += component.pool.total(rng)
        if hit_outcome == HitOutcome.CRIT:
            # Roll again for crits
            total += component.pool.total(rng)
        
        total += component.flat_bonus

    return total