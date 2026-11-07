"""
Pins seeded simulation output end to end.

RNG draw order is part of the reproducibility contract: the same seed and plan
must keep producing the same numbers. If a deliberate rule change alters them,
update the expected values in the same commit and say so in its message.
This module builds its plans explicitly so unrelated helper changes can't move
the numbers.
"""

from bg3sim.domain.attacks import AttackBonus, AttackBonusComponent, AttackProfile
from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.damages import DamageComponent, DamageProfile
from bg3sim.domain.dice import AppliedPoolModifier, DicePool
from bg3sim.domain.predicates import HadHit
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.turns import (
    ActionCost,
    ActionType,
    TurnBudgetSpec,
    TurnPlan,
    TurnStep,
)
from bg3sim.domain.types import DamageType, RollMode
from bg3sim.engine.dice_modifiers import RerollOnceIfIn, RollEachDieTwiceKeepHigher
from bg3sim.engine.rng import RNG
from bg3sim.engine.simulation import simulate_turns
from bg3sim.reporting.aggregate import total_damage_by_source
from bg3sim.scenarios.sweep import sweep_ac


def _rapier_plan() -> TurnPlan:
    rapier = AttackProfile(
        name='Rapier',
        attack_bonus=AttackBonus.flat(8, SourceRef(SourceKind.OTHER, 'Dex + Prof')),
        damage=DamageProfile(
            components=[
                DamageComponent(
                    source=SourceRef(SourceKind.WEAPON, 'Rapier'),
                    pool=DicePool.from_label('1d8'),
                    flat_bonus=4,
                    damage_type=DamageType.PIERCING,
                )
            ]
        ),
    )
    return TurnPlan(steps=[TurnStep(cost=ActionCost(ActionType.ACTION), attack=rapier)])


def _greataxe_and_lucky_off_hand_plan() -> TurnPlan:
    greataxe = AttackProfile(
        name='Greataxe',
        attack_bonus=AttackBonus.flat(8, SourceRef(SourceKind.OTHER, 'Str + Prof')),
        damage=DamageProfile(
            components=[
                DamageComponent(
                    source=SourceRef(SourceKind.WEAPON, 'Greataxe'),
                    pool=DicePool.from_label('1d12'),
                    flat_bonus=6,
                    damage_type=DamageType.SLASHING,
                    applied_modifiers=[
                        AppliedPoolModifier(
                            source=SourceRef(SourceKind.CLASS_FEATURE, 'GWF'),
                            modifier=RerollOnceIfIn(values={1, 2}),
                        ),
                        AppliedPoolModifier(
                            source=SourceRef(SourceKind.FEAT, 'Savage Attacker'),
                            modifier=RollEachDieTwiceKeepHigher(),
                        ),
                    ],
                )
            ]
        ),
        crit_min=19,
    )
    lucky_dagger = AttackProfile(
        name='Off-hand dagger',
        attack_bonus=AttackBonus(
            components=[
                AttackBonusComponent(SourceRef(SourceKind.ATTRIBUTE, 'DEX'), flat=4),
                AttackBonusComponent(
                    SourceRef(SourceKind.SPELL, 'Bless'),
                    pool=DicePool.from_label('1d4'),
                ),
            ]
        ),
        damage=DamageProfile(
            components=[
                DamageComponent(
                    source=SourceRef(SourceKind.WEAPON, 'Dagger'),
                    pool=DicePool.from_label('1d4'),
                    flat_bonus=1,
                    damage_type=DamageType.PIERCING,
                ),
                DamageComponent(
                    source=SourceRef(SourceKind.ITEM, 'Fire coating'),
                    pool=DicePool.from_label('1d4'),
                    damage_type=DamageType.FIRE,
                ),
            ]
        ),
        spec=D20TestSpec(mode=RollMode.DISADVANTAGE, halfling_luck=True),
    )
    return TurnPlan(
        steps=[
            TurnStep(cost=ActionCost(ActionType.ACTION), attack=greataxe),
            TurnStep(
                cost=ActionCost(ActionType.BONUS_ACTION),
                attack=lucky_dagger,
                condition=HadHit(),
            ),
        ]
    )


SNEAK_ATTACK = DamageComponent(
    source=SourceRef(SourceKind.CLASS_FEATURE, 'Sneak Attack'),
    pool=DicePool.from_label('2d6'),
    damage_type=DamageType.PIERCING,
)


def _thief_dual_daggers_with_sneak_attack_plan() -> TurnPlan:
    def dagger(name: str, flat_bonus: int) -> AttackProfile:
        return AttackProfile(
            name=name,
            attack_bonus=AttackBonus.flat(7, SourceRef(SourceKind.OTHER, 'Dex + Prof')),
            damage=DamageProfile(
                components=[
                    DamageComponent(
                        source=SourceRef(SourceKind.WEAPON, name),
                        pool=DicePool.from_label('1d4'),
                        flat_bonus=flat_bonus,
                        damage_type=DamageType.PIERCING,
                    )
                ]
            ),
            spec=D20TestSpec(mode=RollMode.ADVANTAGE),
            once_per_turn_damage=[SNEAK_ATTACK],
        )

    return TurnPlan(
        steps=[
            TurnStep(cost=ActionCost(ActionType.ACTION), attack=dagger('Main', 5)),
            TurnStep(cost=ActionCost(ActionType.BONUS_ACTION), attack=dagger('Off', 1)),
            TurnStep(cost=ActionCost(ActionType.BONUS_ACTION), attack=dagger('Off', 1)),
        ]
    )


def test_single_attack_plan_seeded_damage() -> None:
    sim = simulate_turns(RNG(seed=42), _rapier_plan(), target_ac=16, n_turns=1000)

    assert sum(sim.damage_per_turn) == EXPECTED_RAPIER_TOTAL
    assert sim.damage_per_turn[:12] == EXPECTED_RAPIER_HEAD


def test_modifiers_luck_bonus_dice_and_conditions_seeded_damage() -> None:
    sim = simulate_turns(
        RNG(seed=7), _greataxe_and_lucky_off_hand_plan(), target_ac=15, n_turns=1000
    )

    assert sum(sim.damage_per_turn) == EXPECTED_COMBO_TOTAL
    assert sim.damage_per_turn[:12] == EXPECTED_COMBO_HEAD
    assert len(sim.all_attacks) == EXPECTED_COMBO_ATTACKS


def test_sneak_attack_plan_seeded_damage() -> None:
    sim = simulate_turns(
        RNG(seed=11),
        _thief_dual_daggers_with_sneak_attack_plan(),
        target_ac=16,
        n_turns=1000,
        budget_spec=TurnBudgetSpec(actions=1, bonus_actions=2),
    )

    assert sum(sim.damage_per_turn) == EXPECTED_SNEAK_TOTAL
    assert (
        total_damage_by_source(sim)[SNEAK_ATTACK.source] == EXPECTED_SNEAK_ATTACK_ONLY
    )


def test_ac_sweep_seeded_totals() -> None:
    rows = sweep_ac(
        RNG(seed=99),
        _rapier_plan(),
        [12, 16, 20],
        n_turns=500,
        budget_spec=TurnBudgetSpec(),
    )

    assert [row.metrics.total_damage for row in rows] == EXPECTED_SWEEP_TOTALS


# Values produced by the engine before the 2026-11 refactor (commit 67c02aa).
# The combo plan's values changed with the BG3 Halfling Luck fix (S3): its
# off-hand rolls with disadvantage and luck, and a natural 1 on either die is
# now rerolled, which draws extra dice and shifts the seeded stream.
EXPECTED_RAPIER_TOTAL = 5999
EXPECTED_RAPIER_HEAD: list[int] = [0, 0, 8, 7, 0, 6, 11, 0, 0, 0, 0, 5]
EXPECTED_COMBO_TOTAL = 12625
EXPECTED_COMBO_HEAD: list[int] = [13, 16, 0, 13, 0, 28, 0, 20, 17, 18, 33, 10]
EXPECTED_COMBO_ATTACKS = 1691
EXPECTED_SWEEP_TOTALS: list[int] = [3726, 2761, 2005]
# Sneak Attack (once-per-turn damage, S4): 7770 / 1000 turns is 7.77 per turn,
# matching the analytic first-hit expectation of ~7.78.
EXPECTED_SNEAK_TOTAL = 20766
EXPECTED_SNEAK_ATTACK_ONLY = 7770
