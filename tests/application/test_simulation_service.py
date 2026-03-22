import pytest

from bg3sim.application.dto.simulation_requests import (
    AcSweepRequest,
    TurnSimulationRequest,
)
from bg3sim.application.exceptions import UseCaseExecutionError, UseCaseValidationError
from bg3sim.application.services.simulation_service import SimulationService
from bg3sim.domain.attacks import AttackBonus, AttackProfile
from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.damages import DamageComponent, DamageProfile
from bg3sim.domain.dice import DicePool
from bg3sim.domain.exceptions import TurnPlanValidationError
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.turns import (
    ActionCost,
    ActionType,
    TurnBudgetSpec,
    TurnPlan,
    TurnStep,
)
from bg3sim.domain.types import DamageType, RollMode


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
    plan = TurnPlan(steps=steps)
    budget = TurnBudgetSpec(actions=1, bonus_actions=1)
    return plan, budget


def test_simulate_turns_returns_metrics() -> None:
    service = SimulationService()
    plan, budget = _build_basic_plan()

    result = service.simulate_turns(
        TurnSimulationRequest(
            plan=plan,
            target_ac=16,
            n_turns=500,
            seed=123,
            budget_spec=budget,
        )
    )

    assert result.sample_size == 500
    assert result.seed == 123
    assert result.metrics.total_damage >= 0
    assert result.metrics.mean_damage >= 0.0
    assert 0.0 <= result.metrics.hit_rate <= 1.0
    assert 0.0 <= result.metrics.crit_rate <= 1.0
    assert 0.0 <= result.metrics.miss_rate <= 1.0
    assert 0.0 <= result.metrics.zero_damage_rate <= 1.0


def test_simulate_turns_is_deterministic_with_seed() -> None:
    service = SimulationService()
    plan, budget = _build_basic_plan()
    request = TurnSimulationRequest(
        plan=plan,
        target_ac=16,
        n_turns=300,
        seed=777,
        budget_spec=budget,
    )

    result1 = service.simulate_turns(request)
    result2 = service.simulate_turns(request)

    assert result1 == result2


def test_simulate_turns_rejects_invalid_turn_count() -> None:
    service = SimulationService()
    plan, budget = _build_basic_plan()

    with pytest.raises(UseCaseValidationError, match='n_turns must be positive'):
        service.simulate_turns(
            TurnSimulationRequest(
                plan=plan,
                target_ac=16,
                n_turns=0,
                budget_spec=budget,
            )
        )


def test_simulate_turns_wraps_domain_errors_as_use_case_execution() -> None:
    service = SimulationService()
    plan, _ = _build_basic_plan()

    with pytest.raises(UseCaseExecutionError) as exc_info:
        service.simulate_turns(
            TurnSimulationRequest(
                plan=plan,
                target_ac=16,
                n_turns=100,
                budget_spec=TurnBudgetSpec(actions=0, bonus_actions=0),
            )
        )

    assert isinstance(exc_info.value.__cause__, TurnPlanValidationError)


def test_sweep_ac_returns_rows_for_each_ac() -> None:
    service = SimulationService()
    plan, budget = _build_basic_plan()

    result = service.sweep_ac(
        AcSweepRequest(
            plan=plan,
            ac_values=[18, 14, 16],
            n_turns=200,
            seed=42,
            budget_spec=budget,
        )
    )

    assert result.seed == 42
    assert [row.ac for row in result.rows] == [14, 16, 18]
    assert all(row.sample_size == 200 for row in result.rows)
    assert all(row.metrics.mean_damage >= 0.0 for row in result.rows)
    assert [row.ac for row in result.rows] == [14, 16, 18]
    assert all(row.sample_size == 200 for row in result.rows)
    assert all(row.metrics.mean_damage >= 0.0 for row in result.rows)
