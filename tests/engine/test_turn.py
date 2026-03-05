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
from bg3sim.engine.simulation import TurnsSimResult, simulate_turns
from bg3sim.engine.turn import resolve_turn


def test_simulate_turns_invalid_n_turns() -> None:
    rng = RNG(seed=123)
    plan = TurnPlan(steps=[TurnStep()])
    with pytest.raises(ValueError, match='n_turns must be positive'):
        simulate_turns(rng=rng, plan=plan, target_ac=10, n_turns=0)


def test_simulate_turns_deterministic() -> None:
    src = SourceRef(kind=SourceKind.WEAPON, name='Test Sword')
    dmg = DamageProfile(
        components=[
            DamageComponent(
                source=src,
                pool=DicePool.from_label('1d6'),
                flat_bonus=2,
                damage_type=DamageType.SLASHING,
            )
        ]
    )

    attack_bonus = AttackBonus.flat(
        999, source=SourceRef(kind=SourceKind.OTHER, name='Test Bonus')
    )  # basically always hit except nat 1; keep AC tiny
    attack = AttackProfile(
        name='swing',
        attack_bonus=attack_bonus,
        damage=dmg,
        spec=D20TestSpec(mode=RollMode.NORMAL, halfling_luck=False),
        crit_min=20,
    )

    attack_steps = (
        TurnStep(cost=ActionCost(ActionType.ACTION), attack=attack),
        TurnStep(cost=ActionCost(ActionType.ACTION), attack=attack),
        TurnStep(cost=ActionCost(ActionType.BONUS_ACTION), attack=attack),
    )
    budget_spec = TurnBudgetSpec(actions=2, bonus_actions=1)
    plan = TurnPlan(steps=attack_steps)

    rng1 = RNG(seed=123)
    rng2 = RNG(seed=123)

    sim1 = simulate_turns(
        rng=rng1, plan=plan, target_ac=1, n_turns=200, budget_spec=budget_spec
    )
    sim2 = simulate_turns(
        rng=rng2, plan=plan, target_ac=1, n_turns=200, budget_spec=budget_spec
    )

    assert sim1.damage_per_turn == sim2.damage_per_turn
    assert sim1.all_attacks == sim2.all_attacks


def test_turns_simresult_empty_rejected() -> None:
    with pytest.raises(ValueError):
        TurnsSimResult(turns=[])


def test_turns_simresult_empty_rejected() -> None:
    with pytest.raises(ValueError):
        TurnsSimResult(turns=[])


def test_resolve_turn_raises_if_plan_exceeds_budget() -> None:
    plan = TurnPlan(
        steps=(
            TurnStep(cost=ActionCost(ActionType.ACTION, 1)),
            TurnStep(cost=ActionCost(ActionType.ACTION, 1)),
        )
    )
    budget_spec = TurnBudgetSpec(actions=1, bonus_actions=1)

    with pytest.raises(
        ValueError, match=r'TurnPlan requires 2 actions but budget has 1'
    ):
        resolve_turn(RNG(seed=1), plan=plan, target_ac=10, budget_spec=budget_spec)
