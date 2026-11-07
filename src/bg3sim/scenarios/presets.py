from bg3sim.domain.attacks import AttackBonus, AttackProfile
from bg3sim.domain.damages import DamageComponent, DamageProfile
from bg3sim.domain.dice import DicePool
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.turns import ActionCost, ActionType, TurnPlan, TurnStep
from bg3sim.domain.types import DamageType


def default_turn_plan() -> TurnPlan:
    """
    One rapier attack with the Action: +8 to hit, 1d8 + 4 piercing, crit on 20.
    Used when an API request doesn't provide its own plan.
    """
    attack = AttackProfile(
        name='default_rapier_attack',
        attack_bonus=AttackBonus.flat(
            8, source=SourceRef(kind=SourceKind.OTHER, name='Dex + Proficiency')
        ),
        damage=DamageProfile(
            components=(
                DamageComponent(
                    source=SourceRef(kind=SourceKind.WEAPON, name='Default Rapier'),
                    pool=DicePool.from_label('1d8'),
                    flat_bonus=4,
                    damage_type=DamageType.PIERCING,
                ),
            )
        ),
    )
    return TurnPlan(
        steps=(TurnStep(cost=ActionCost(ActionType.ACTION), attack=attack),)
    )
