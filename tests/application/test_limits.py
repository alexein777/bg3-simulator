"""What a turn costs to simulate (application/limits.py, roadmap L1b)."""

import pytest

from bg3sim.application.limits import RequestLimits, TurnWork
from bg3sim.domain.attacks import AttackBonus, AttackBonusComponent, AttackProfile
from bg3sim.domain.damages import DamageComponent, DamageProfile
from bg3sim.domain.dice import AppliedPoolModifier, DicePool
from bg3sim.domain.saves import SaveOnSuccess, SaveProfile
from bg3sim.domain.turns import ActionCost, ActionType, TurnPlan, TurnStep
from bg3sim.domain.types import Ability, DamageType
from bg3sim.engine.dice_modifiers import RerollOnceIfIn
from tests.support import action_and_bonus_action_plan, sneak_attack, source

GREAT_WEAPON_FIGHTING = AppliedPoolModifier(
    source=source('Great Weapon Fighting'), modifier=RerollOnceIfIn(values={1, 2})
)


def _damage(
    dice: str | None, flat: int = 0, *, modified: bool = False
) -> DamageComponent:
    return DamageComponent(
        source=source('Part'),
        pool=DicePool.from_label(dice) if dice else None,
        flat_bonus=flat,
        damage_type=DamageType.FIRE,
        applied_modifiers=(GREAT_WEAPON_FIGHTING,) if modified else (),
    )


def test_a_turn_counts_its_parts_and_dice_on_every_roll() -> None:
    # Three rolls, each with 2 to-hit parts (+5, 1d4), 2 damage parts (2d6
    # with GWF, +3) and Sneak Attack's 2d6; then one save of 8d6.
    attack = AttackProfile(
        name='Greatsword',
        attack_bonus=AttackBonus(
            components=[
                AttackBonusComponent(source=source('Strength'), flat=5),
                AttackBonusComponent(
                    source=source('Bless'), pool=DicePool.from_label('1d4')
                ),
            ]
        ),
        damage=DamageProfile(
            components=[_damage('2d6', modified=True), _damage(None, 3)]
        ),
        once_per_turn_damage=[sneak_attack('2d6')],
    )
    fireball = SaveProfile(
        name='Fireball',
        dc=15,
        ability=Ability.DEXTERITY,
        damage=DamageProfile(components=[_damage('8d6')]),
        on_success=SaveOnSuccess.HALF,
    )
    plan = TurnPlan(
        steps=[
            TurnStep(cost=ActionCost(ActionType.ACTION), attack=attack, attack_count=3),
            TurnStep(cost=ActionCost(ActionType.ACTION), save=fireball),
            # A step that rolls nothing costs nothing.
            TurnStep(cost=ActionCost(ActionType.FREE)),
        ]
    )

    work = TurnWork.of(plan)

    assert work == TurnWork(
        rolls=4,
        parts=3 * 5 + 1,
        dice=3 * (1 + 2 + 2) + 8,
        modified_parts=3,
        modified_dice=6,
    )
    # 3 + 2.5 x 4 + 1 x 16 + 3.5 x 3 + 0.2 x 23 + 0.5 x 6
    assert work.cost == pytest.approx(47.1)


def test_the_default_cap_leaves_room_for_heavy_builds() -> None:
    plan, _ = action_and_bonus_action_plan()

    # Two rapier attacks: about 12 µs a turn, a fortieth of the cap.
    assert TurnWork.of(plan).cost == pytest.approx(12.4)
    assert RequestLimits().max_turn_cost == 500
