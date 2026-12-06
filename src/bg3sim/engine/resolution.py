from bg3sim.domain.attacks import (
    AttackBonus,
    AttackBonusRollContribution,
    AttackBonusRollResult,
    AttackRollResult,
)
from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.random_source import RandomSource
from bg3sim.domain.types import HitOutcome
from bg3sim.engine.rolls import roll_d20_test, roll_pool_total


def roll_attack_bonus(
    rng: RandomSource, attack_bonus: AttackBonus
) -> AttackBonusRollResult:
    """Roll each bonus component (flat part plus dice, if any), keeping attribution."""
    contributions = []
    for component in attack_bonus.components:
        amount = component.flat
        if component.pool is not None:
            amount += roll_pool_total(rng, pool=component.pool)

        contributions.append(
            AttackBonusRollContribution(source=component.source, amount=amount)
        )

    return AttackBonusRollResult(contributions=contributions)


def classify_attack_roll(
    natural_roll: int, total: int, target_ac: int, crit_min: int = 20
) -> HitOutcome:
    """
    Decide the outcome of an attack roll (BG3 rules, see docs/rules/mechanics.md):
      - a natural 1 always misses
      - a natural roll >= crit_min always crits (and therefore hits)
      - otherwise the attack hits when total >= target AC
    """
    if natural_roll == 1:
        return HitOutcome.MISS
    if natural_roll >= crit_min:
        return HitOutcome.CRIT
    if total >= target_ac:
        return HitOutcome.HIT
    return HitOutcome.MISS


def resolve_attack_roll(
    rng: RandomSource,
    spec: D20TestSpec,
    attack_bonus: AttackBonus,
    target_ac: int,
    crit_min: int = 20,
) -> AttackRollResult:
    """Roll the d20 test, then the attack bonus, and classify the outcome."""
    natural = roll_d20_test(rng, spec=spec)
    bonus = roll_attack_bonus(rng, attack_bonus=attack_bonus)
    outcome = classify_attack_roll(
        natural_roll=natural,
        total=natural + bonus.total,
        target_ac=target_ac,
        crit_min=crit_min,
    )
    return AttackRollResult(
        natural_roll=natural, bonus_result=bonus, hit_outcome=outcome
    )
