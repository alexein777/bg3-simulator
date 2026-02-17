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
    hit_outcome = resolve_attack_roll(
        rng=rng,
        spec=profile.spec,
        attack_bonus=profile.attack_bonus,
        target_ac=target_ac,
        crit_min=profile.crit_min,
    )
    damage = roll_damage(rng, profile=profile.damage, hit_outcome=hit_outcome)
    return AttackResult(hit_outcome=hit_outcome, damage_result=damage)
