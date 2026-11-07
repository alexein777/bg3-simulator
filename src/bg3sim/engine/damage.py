from bg3sim.domain.damages import DamageContribution, DamageProfile, DamageResult
from bg3sim.domain.types import HitOutcome
from bg3sim.engine.rng import RNG
from bg3sim.engine.rolls import roll_pool


def roll_damage(
    rng: RNG, profile: DamageProfile, hit_outcome: HitOutcome
) -> DamageResult:
    """
    Roll total damage for a given outcome.

    Policy (BG3-like):
      - MISS: 0
      - HIT: roll each component once
      - CRIT: roll each component's dice pool twice, add flat once
      - components without dice deal their flat bonus (no extra on CRIT)

    Result includes total damage and breakdown by component.
    Each component's contribution includes source reference, damage type, and amount.
    """

    if hit_outcome == HitOutcome.MISS:
        return DamageResult(total=0, contributions=[])

    total = 0
    contributions = []
    for component in profile.components:
        amount = 0
        if component.pool is not None:
            # Roll once for the component; for crits we roll again and add both.
            first_roll = roll_pool(
                rng, pool=component.pool, modifiers=component.dice_modifiers
            )
            amount += first_roll.total

            if hit_outcome == HitOutcome.CRIT:
                second_roll = roll_pool(
                    rng, pool=component.pool, modifiers=component.dice_modifiers
                )
                amount += second_roll.total

        # Add flat bonus once per component
        amount += component.flat_bonus
        total += amount

        contributions.append(
            DamageContribution(
                source=component.source,
                damage_type=component.damage_type,
                amount=amount,
            )
        )

    return DamageResult(total=total, contributions=contributions)
