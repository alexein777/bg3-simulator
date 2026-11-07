import pytest

from bg3sim.domain.attacks import AttackBonus, AttackProfile
from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.damages import DamageComponent, DamageProfile
from bg3sim.domain.dice import DicePool
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.turns import (
    ActionCost,
    ActionType,
    TurnBudgetSpec,
    TurnPlan,
    TurnStep,
)
from bg3sim.domain.types import DamageType, RollMode
from bg3sim.engine.rng import RNG
from bg3sim.scenarios.exceptions import ScenarioLookupError, ScenarioValidationError
from bg3sim.scenarios.sweep import SweepRow, sweep_ac


def _build_basic_plan() -> tuple[TurnPlan, TurnBudgetSpec]:
    source = SourceRef(kind=SourceKind.WEAPON, name='Test Rapier')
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
        name='rapier_attack',
        attack_bonus=attack_bonus,
        damage=damage_profile,
        spec=D20TestSpec(mode=RollMode.NORMAL, halfling_luck=False),
        crit_min=20,
    )

    steps = (
        TurnStep(cost=ActionCost(ActionType.ACTION), attack=profile),
        TurnStep(cost=ActionCost(ActionType.BONUS_ACTION), attack=profile),
    )
    return TurnPlan(steps=steps), TurnBudgetSpec(actions=1, bonus_actions=1)


def test_sweep_ac_rejects_empty_range() -> None:
    plan, budget = _build_basic_plan()

    with pytest.raises(ScenarioValidationError, match='AC range cannot be empty'):
        sweep_ac(
            rng=RNG(seed=1),
            plan=plan,
            ac_range=[],
            n_turns=100,
            budget_spec=budget,
        )


def test_sweep_ac_rejects_non_positive_ac_values() -> None:
    plan, budget = _build_basic_plan()

    with pytest.raises(
        ScenarioValidationError, match='AC values must be positive integers'
    ):
        sweep_ac(
            rng=RNG(seed=1),
            plan=plan,
            ac_range=[0, 10, 12],
            n_turns=100,
            budget_spec=budget,
        )


def test_sweep_ac_rejects_non_positive_turn_count() -> None:
    plan, budget = _build_basic_plan()

    with pytest.raises(
        ScenarioValidationError, match='Number of turns must be a positive integer'
    ):
        sweep_ac(
            rng=RNG(seed=1),
            plan=plan,
            ac_range=[12, 14],
            n_turns=0,
            budget_spec=budget,
        )


def test_sweep_row_lookup_raises_when_missing() -> None:
    plan, budget = _build_basic_plan()
    rows = sweep_ac(
        rng=RNG(seed=1),
        plan=plan,
        ac_range=[12, 14],
        n_turns=30,
        budget_spec=budget,
    )

    with pytest.raises(ScenarioLookupError, match='No row found for AC 99'):
        SweepRow.get_by_ac(rows, 99)


def test_sweep_row_lookup_returns_matching_row() -> None:
    plan, budget = _build_basic_plan()
    rows = sweep_ac(
        rng=RNG(seed=1),
        plan=plan,
        ac_range=[12, 14],
        n_turns=30,
        budget_spec=budget,
    )

    row = SweepRow.get_by_ac(rows, 14)
    assert row.ac == 14


def test_sweep_ac_accepts_a_generator() -> None:
    # Regression: the AC iterable used to be consumed twice, yielding no rows.
    plan, budget = _build_basic_plan()
    rows = sweep_ac(
        rng=RNG(seed=1),
        plan=plan,
        ac_range=(ac for ac in [12, 14]),
        n_turns=10,
        budget_spec=budget,
    )

    assert [row.ac for row in rows] == [12, 14]
