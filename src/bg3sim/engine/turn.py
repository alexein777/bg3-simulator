from bg3sim.domain.turns import TurnPlan, TurnResult
from bg3sim.engine.attack import resolve_attack
from bg3sim.engine.rng import RNG


def resolve_turn(rng: RNG, plan: TurnPlan, target_ac: int) -> TurnResult:
    """
    Resolve a turn based on the given plan.
    For each action and bonus action, resolve the attack and collect results.
    """
    if target_ac <= 0:
        raise ValueError('Target AC must be a positive integer')

    attacks = []
    for attack_profile in plan.actions:
        attack = resolve_attack(rng, profile=attack_profile, target_ac=target_ac)
        attacks.append(attack)

    for attack_profile in plan.bonus_actions:
        attack = resolve_attack(rng, profile=attack_profile, target_ac=target_ac)
        attacks.append(attack)

    return TurnResult(attacks=attacks)
