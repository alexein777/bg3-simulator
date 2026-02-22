from bg3sim.domain.attacks import (
    AttackBonus,
    AttackBonusRollContribution,
    AttackBonusRollResult,
    AttackRollResult,
)
from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.types import HitOutcome
from bg3sim.engine.rng import RNG
from bg3sim.engine.rolls import roll_d20_test, roll_pool


def roll_attack_bonus(rng: RNG, attack_bonus: AttackBonus) -> AttackBonusRollResult:
    """
    Roll the attack bonus, which may include a flat bonus and/or a dice pool.
    Returns the total bonus and a breakdown of contributions by source.
    """
    total = 0
    contributions = []
    for component in attack_bonus.components:
        amount = component.flat if component.has_flat else 0
        if component.has_pool:
            pool_roll = roll_pool(rng, pool=component.pool)
            amount += pool_roll.total

        contribution = AttackBonusRollContribution(
            source=component.source, amount=amount
        )
        contributions.append(contribution)
        total += amount

    return AttackBonusRollResult(total=total, contributions=tuple(contributions))


def resolve_attack_roll(
    rng: RNG,
    spec: D20TestSpec,
    attack_bonus: AttackBonus,
    target_ac: int,
    crit_min: int = 20,
) -> AttackRollResult:
    """
    Resolve an attack roll against a target AC, returning the hit outcome and
    breakdown of the roll.

    Policy (BG3-like):
        - Nat 1 always misses
        - Nat 20 always crits
        - Otherwise, compare total to AC to determine hit vs miss
        - If hit, compare natural roll to crit_min to determine hit vs crit
    """
    natural = roll_d20_test(rng, spec=spec)
    bonus = roll_attack_bonus(rng, attack_bonus=attack_bonus)
    total = natural + bonus.total

    # Nat 1 always misses
    if natural == 1:
        return AttackRollResult(
            natural_roll=natural, bonus_result=bonus, hit_outcome=HitOutcome.MISS
        )

    # Nat 20 always crits
    if natural == 20:
        return AttackRollResult(
            natural_roll=natural, bonus_result=bonus, hit_outcome=HitOutcome.CRIT
        )

    # Check if the attack hits
    hit = total >= target_ac
    if not hit:
        return AttackRollResult(
            natural_roll=natural, bonus_result=bonus, hit_outcome=HitOutcome.MISS
        )

    # Check if the attack crits (only nat compares to crit_min)
    if natural >= crit_min:
        return AttackRollResult(
            natural_roll=natural, bonus_result=bonus, hit_outcome=HitOutcome.CRIT
        )

    # Otherwise it's a normal hit
    return AttackRollResult(
        natural_roll=natural, bonus_result=bonus, hit_outcome=HitOutcome.HIT
    )
