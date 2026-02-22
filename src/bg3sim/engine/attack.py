from bg3sim.domain.attacks import AttackProfile, AttackResult
from bg3sim.engine.damage import roll_damage
from bg3sim.engine.resolution import resolve_attack_roll
from bg3sim.engine.rng import RNG


def resolve_attack(
    rng: RNG,
    profile: AttackProfile,
    target_ac: int,
) -> AttackResult:
    """
    Resolve an attack against a target with the given AC,
    returning the hit outcome and damage dealt.
    """
    attack_roll_result = resolve_attack_roll(
        rng=rng,
        spec=profile.spec,
        attack_bonus=profile.attack_bonus,
        target_ac=target_ac,
        crit_min=profile.crit_min,
    )
    damage_result = roll_damage(
        rng, profile=profile.damage, hit_outcome=attack_roll_result.hit_outcome
    )
    return AttackResult(
        attack_roll_result=attack_roll_result,
        damage_result=damage_result,
    )
