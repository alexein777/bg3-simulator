from bg3sim.domain.attacks import AttackProfile, AttackResult
from bg3sim.domain.random_source import RandomSource
from bg3sim.engine.damage import roll_damage
from bg3sim.engine.resolution import resolve_attack_roll


def resolve_attack(
    rng: RandomSource,
    profile: AttackProfile,
    target_ac: int,
) -> AttackResult:
    """Resolve one attack against a target AC: attack roll first, then damage."""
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
