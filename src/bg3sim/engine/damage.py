from collections.abc import Sequence

from bg3sim.domain.damages import (
    DamageComponent,
    DamageContribution,
    DamageProfile,
    DamageResult,
)
from bg3sim.domain.random_source import RandomSource
from bg3sim.domain.types import HitOutcome
from bg3sim.engine.rolls import roll_pool_total


def roll_damage(
    rng: RandomSource,
    profile: DamageProfile,
    hit_outcome: HitOutcome,
    riders: Sequence[DamageComponent] = (),
) -> DamageResult:
    """
    Roll damage for an attack outcome (BG3 rules, see docs/rules/mechanics.md):
      - MISS: no damage
      - HIT: each component rolls its dice once and adds its flat bonus
      - CRIT: each component rolls its dice twice; the flat bonus is added once,
        so flat-only components deal no extra damage
    The profile's components resolve in order, then ``riders`` (once-per-turn
    damage such as Sneak Attack) under the same rules. Each contribution keeps
    its source and type.
    """
    if hit_outcome == HitOutcome.MISS:
        return DamageResult()

    pool_rolls = 2 if hit_outcome == HitOutcome.CRIT else 1
    return DamageResult(
        contributions=[
            DamageContribution(
                source=component.source,
                damage_type=component.damage_type,
                amount=_roll_component(rng, component, pool_rolls),
            )
            for component in (*profile.components, *riders)
        ]
    )


def _roll_component(
    rng: RandomSource, component: DamageComponent, pool_rolls: int
) -> int:
    amount = 0
    if component.pool is not None:
        modifiers = component.dice_modifiers if component.applied_modifiers else ()
        for _ in range(pool_rolls):
            amount += roll_pool_total(rng, pool=component.pool, modifiers=modifiers)

    return amount + component.flat_bonus
