import pytest

from bg3sim.domain.attacks import (
    AttackBonus,
    AttackBonusRollResult,
    AttackProfile,
    AttackResult,
    AttackRollResult,
)
from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.damages import (
    DamageComponent,
    DamageContribution,
    DamageProfile,
    DamageResult,
)
from bg3sim.domain.dice import DicePool
from bg3sim.domain.predicates import And, HadCrit, HadHit, LastAttackWasCrit
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.turns import (
    ActionCost,
    ActionType,
    TurnBudgetSpec,
    TurnPlan,
    TurnStep,
)
from bg3sim.domain.types import DamageType, HitOutcome, RollMode
from bg3sim.engine.exceptions import SimulationParameterError
from bg3sim.engine.rng import RNG
from bg3sim.engine.simulation import TurnsSimResult, simulate_turns
from bg3sim.engine.turn import resolve_turn


@pytest.fixture
def attack_profile(mocker) -> AttackProfile:
    fake_bonus = mocker.Mock(spec=AttackBonus)
    fake_damage = mocker.Mock(spec=DamageProfile)
    return AttackProfile(
        name="Test profile",
        attack_bonus=fake_bonus,
        damage=fake_damage,
    )


@pytest.fixture
def attack_res1() -> AttackResult:
    return AttackResult(
        damage_result=DamageResult(
            total=10,
            contributions=[
                DamageContribution(
                    source=SourceRef(kind=SourceKind.WEAPON, name='test_weapon'),
                    damage_type='slashing',
                    amount=10,
                )
            ],
        ),
        attack_roll_result=AttackRollResult(
            natural_roll=15,
            bonus_result=AttackBonusRollResult(total=5, contributions=[]),
            hit_outcome=HitOutcome.HIT,
        ),
    )


@pytest.fixture
def attack_res2() -> AttackResult:
    return AttackResult(
        damage_result=DamageResult(
            total=20,
            contributions=[
                DamageContribution(
                    source=SourceRef(kind=SourceKind.SPELL, name='test_spell'),
                    damage_type='fire',
                    amount=20,
                )
            ],
        ),
        attack_roll_result=AttackRollResult(
            natural_roll=18,
            bonus_result=AttackBonusRollResult(total=7, contributions=[]),
            hit_outcome=HitOutcome.CRIT,
        ),
    )


def test_simulate_turns_invalid_n_turns() -> None:
    rng = RNG(seed=123)
    plan = TurnPlan(steps=[TurnStep()])
    with pytest.raises(SimulationParameterError, match='n_turns must be positive'):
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
    with pytest.raises(SimulationParameterError):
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


def test_resolve_turn_raises_if_target_ac_invalid() -> None:
    plan = TurnPlan(steps=(TurnStep(),))
    with pytest.raises(
        SimulationParameterError, match='Target AC must be a positive integer'
    ):
        resolve_turn(RNG(seed=1), plan=plan, target_ac=0)


def test_resolve_turn_executes_all_unconditional_steps_when_budget_sufficient(
    mocker,
    attack_profile,
    attack_res1,
) -> None:
    mocker.patch(
        'bg3sim.engine.turn.resolve_attack',
        return_value=attack_res1,
    )

    plan = TurnPlan(
        steps=(
            TurnStep(cost=ActionCost(ActionType.ACTION, 1), attack=attack_profile),
            TurnStep(cost=ActionCost(ActionType.ACTION, 1), attack=attack_profile),
            TurnStep(
                cost=ActionCost(ActionType.BONUS_ACTION, 1),
                attack=attack_profile,
            ),
        )
    )

    res = resolve_turn(
        RNG(seed=1),
        plan=plan,
        target_ac=10,
        budget_spec=TurnBudgetSpec(actions=2, bonus_actions=1),
    )

    assert len(res.attacks) == 3
    assert res.attacks[0] == attack_res1
    assert res.attacks[1] == attack_res1
    assert res.attacks[2] == attack_res1


def test_resolve_turn_skips_conditional_step_when_condition_false(
    mocker,
    attack_profile,
    attack_res1,
) -> None:
    mocker.patch(
        'bg3sim.engine.turn.resolve_attack',
        return_value=attack_res1,
    )

    plan = TurnPlan(
        steps=(
            TurnStep(
                cost=ActionCost(ActionType.BONUS_ACTION, 1),
                attack=attack_profile,
                condition=HadCrit(),
            ),
        )
    )

    res = resolve_turn(
        RNG(seed=1),
        plan=plan,
        target_ac=10,
        budget_spec=TurnBudgetSpec(actions=1, bonus_actions=1),
    )

    assert len(res.attacks) == 0


def test_resolve_turn_executes_conditional_step_when_condition_true(
    mocker,
    attack_profile,
    attack_res1,
    attack_res2,
) -> None:
    mocker.patch(
        'bg3sim.engine.turn.resolve_attack',
        side_effect=[attack_res2, attack_res1],
    )

    plan = TurnPlan(
        steps=(
            TurnStep(
                cost=ActionCost(ActionType.ACTION, 1),
                attack=attack_profile,
            ),
            TurnStep(
                cost=ActionCost(ActionType.BONUS_ACTION, 1),
                attack=attack_profile,
                condition=HadCrit(),
            ),
        )
    )

    res = resolve_turn(
        RNG(seed=1),
        plan=plan,
        target_ac=10,
        budget_spec=TurnBudgetSpec(actions=1, bonus_actions=1),
    )

    assert len(res.attacks) == 2
    assert res.attacks[0] == attack_res2
    assert res.attacks[1] == attack_res1


def test_resolve_turn_conditional_step_blocked_when_budget_spent(
    mocker,
    attack_profile,
    attack_res2,
) -> None:
    mocker.patch(
        'bg3sim.engine.turn.resolve_attack',
        return_value=attack_res2,
    )

    plan = TurnPlan(
        steps=(
            TurnStep(
                cost=ActionCost(ActionType.BONUS_ACTION, 1),
                attack=None,
                name='Drink potion',
            ),
            TurnStep(
                cost=ActionCost(ActionType.ACTION, 1),
                attack=attack_profile,
            ),
            TurnStep(
                cost=ActionCost(ActionType.BONUS_ACTION, 1),
                attack=attack_profile,
                condition=HadCrit(),
            ),
        )
    )

    res = resolve_turn(
        RNG(seed=1),
        plan=plan,
        target_ac=10,
        budget_spec=TurnBudgetSpec(actions=1, bonus_actions=1),
    )

    assert len(res.attacks) == 1
    assert res.attacks[0] == attack_res2


def test_resolve_turn_all_conditionals_executed_if_conditions_met_and_budget_allows(
    mocker,
    attack_profile,
    attack_res2,
) -> None:
    mocker.patch(
        'bg3sim.engine.turn.resolve_attack',
        return_value=attack_res2,
    )

    plan = TurnPlan(
        steps=(
            TurnStep(
                cost=ActionCost(ActionType.ACTION, 1),
                attack=attack_profile,
            ),
            TurnStep(
                cost=ActionCost(ActionType.ACTION, 1),
                attack=attack_profile,
                condition=HadHit(),
            ),
            TurnStep(
                cost=ActionCost(ActionType.BONUS_ACTION, 1),
                attack=attack_profile,
                condition=And(predicates=(HadHit(), HadCrit())),
            ),
            TurnStep(
                cost=ActionCost(ActionType.BONUS_ACTION, 1),
                attack=attack_profile,
                condition=LastAttackWasCrit(),
            ),
        )
    )

    res = resolve_turn(
        RNG(seed=1),
        plan=plan,
        target_ac=10,
        budget_spec=TurnBudgetSpec(actions=2, bonus_actions=2),
    )

    assert len(res.attacks) == 4
    assert all(a == attack_res2 for a in res.attacks)


def test_resolve_turn_allows_plan_with_conditional_step_exceeding_budget_if_optional(
    mocker,
    attack_profile,
    attack_res1,
) -> None:
    mocker.patch(
        'bg3sim.engine.turn.resolve_attack',
        return_value=attack_res1,
    )

    plan = TurnPlan(
        steps=(
            TurnStep(
                cost=ActionCost(ActionType.ACTION, 1),
                attack=attack_profile,
            ),
            TurnStep(
                cost=ActionCost(ActionType.BONUS_ACTION, 1),
                attack=attack_profile,
                condition=HadCrit(),
            ),
        )
    )

    # budget has no bonus action; plan should still be valid because conditional
    # step is optional
    res = resolve_turn(
        RNG(seed=1),
        plan=plan,
        target_ac=10,
        budget_spec=TurnBudgetSpec(actions=1, bonus_actions=0),
    )

    assert len(res.attacks) == 1
