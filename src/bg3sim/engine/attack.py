from collections.abc import Collection

from bg3sim.domain.attacks import AttackProfile, AttackResult
from bg3sim.domain.defenses import DamageDefenses
from bg3sim.domain.random_source import RandomSource
from bg3sim.domain.sources import SourceRef
from bg3sim.domain.types import HitOutcome
from bg3sim.engine.damage import roll_damage
from bg3sim.engine.defenses import defend_attack
from bg3sim.engine.resolution import resolve_attack_roll


def resolve_attack(
    rng: RandomSource,
    profile: AttackProfile,
    target_ac: int,
    spent_once_per_turn: Collection[SourceRef] = frozenset(),
    defenses: DamageDefenses = DamageDefenses(),
) -> AttackResult:
    """
    Resolve one attack against a target: attack roll first, then damage, then
    the target's ``defenses`` (resistances, vulnerabilities, immunities).

    On a hit, the profile's once-per-turn damage is added unless its source is
    in ``spent_once_per_turn`` (already used this turn).
    """
    attack_roll_result = resolve_attack_roll(
        rng=rng,
        spec=profile.spec,
        attack_bonus=profile.attack_bonus,
        target_ac=target_ac,
        crit_min=profile.crit_min,
    )
    hit_outcome = attack_roll_result.hit_outcome
    # A miss deals no damage, so it never needs the riders.
    riders = (
        [
            rider
            for rider in profile.once_per_turn_damage
            if rider.source not in spent_once_per_turn
        ]
        if profile.once_per_turn_damage and hit_outcome != HitOutcome.MISS
        else []
    )
    damage_result = roll_damage(
        rng, profile=profile.damage, hit_outcome=hit_outcome, riders=riders
    )
    if defenses:
        damage_result = defend_attack(
            damage_result, defenses, own_components=len(profile.damage.components)
        )
    return AttackResult(
        attack_roll_result=attack_roll_result,
        damage_result=damage_result,
    )
