from bg3sim.application.services.simulation_service import SimulationService
from bg3sim.domain.attacks import AttackBonus, AttackProfile
from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.damages import DamageComponent, DamageProfile
from bg3sim.domain.dice import DicePool
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.turns import ActionCost, ActionType, TurnPlan, TurnStep
from bg3sim.domain.types import DamageType, RollMode


def get_simulation_service() -> SimulationService:
    return SimulationService()


def get_default_turn_plan() -> TurnPlan:
    source = SourceRef(kind=SourceKind.WEAPON, name='Default Rapier')
    damage_profile = DamageProfile(
        components=[
            DamageComponent(
                source=source,
                pool=DicePool.from_label('1d8'),
                flat_bonus=4,
                damage_type=DamageType.PIERCING,
            )
        ]
    )
    attack_bonus = AttackBonus.flat(
        8,
        source=SourceRef(kind=SourceKind.OTHER, name='Dex + Proficiency'),
    )
    profile = AttackProfile(
        name='default_rapier_attack',
        attack_bonus=attack_bonus,
        damage=damage_profile,
        spec=D20TestSpec(mode=RollMode.NORMAL, halfling_luck=False),
        crit_min=20,
    )

    return TurnPlan(
        steps=(TurnStep(cost=ActionCost(ActionType.ACTION), attack=profile),)
    )
