"""Turn orchestration: conditions, budget, and step order.

Attack resolution is replaced with canned results so these tests exercise only
the turn logic; attack rules are covered in test_attack/test_resolution.
"""

import pytest
from pytest_mock import MockerFixture

from bg3sim.domain.attacks import AttackResult
from bg3sim.domain.exceptions import TurnPlanValidationError
from bg3sim.domain.predicates import And, HadCrit, HadHit, LastAttackWasCrit
from bg3sim.domain.turns import (
    ActionCost,
    ActionType,
    TurnBudgetSpec,
    TurnPlan,
    TurnStep,
)
from bg3sim.domain.types import HitOutcome
from bg3sim.engine.exceptions import (
    SimulationParameterError,
    TurnResolutionInvariantError,
)
from bg3sim.engine.simulation import simulate_turns
from bg3sim.engine.turn import resolve_turn
from tests.support import (
    SNEAK_ATTACK_SOURCE,
    ScriptedRandom,
    attack_profile,
    attack_result,
    sneak_attack,
)

ATTACK = attack_profile()
HIT = attack_result(10, outcome=HitOutcome.HIT, natural_roll=15)
CRIT = attack_result(20, outcome=HitOutcome.CRIT, natural_roll=20)

ACTION = ActionCost(ActionType.ACTION)
BONUS_ACTION = ActionCost(ActionType.BONUS_ACTION)


def _patch_attacks(mocker: MockerFixture, *results: object) -> None:
    mocker.patch('bg3sim.engine.turn.resolve_attack', side_effect=list(results))


def test_resolve_turn_rejects_non_positive_target_ac() -> None:
    plan = TurnPlan(steps=[TurnStep()])
    with pytest.raises(
        SimulationParameterError, match='Target AC must be a positive integer'
    ):
        resolve_turn(ScriptedRandom([]), plan=plan, target_ac=0)


def test_resolve_turn_rejects_plan_exceeding_budget() -> None:
    plan = TurnPlan(steps=[TurnStep(cost=ACTION), TurnStep(cost=ACTION)])

    with pytest.raises(
        TurnPlanValidationError, match='TurnPlan requires 2 actions but budget has 1'
    ):
        resolve_turn(ScriptedRandom([]), plan=plan, target_ac=10)


def test_resolve_turn_guards_against_unpayable_mandatory_step(
    mocker: MockerFixture,
) -> None:
    # Validation normally makes this unreachable; bypass it to check the guard.
    mocker.patch('bg3sim.engine.turn.validate_turn_plan')
    plan = TurnPlan(steps=[TurnStep(cost=ACTION), TurnStep(cost=ACTION)])

    with pytest.raises(
        TurnResolutionInvariantError, match='insufficient budget to pay for turn step'
    ):
        resolve_turn(ScriptedRandom([]), plan=plan, target_ac=10)


def test_resolve_turn_executes_unconditional_steps_in_order(
    mocker: MockerFixture,
) -> None:
    _patch_attacks(mocker, HIT, CRIT, HIT)
    plan = TurnPlan(
        steps=[
            TurnStep(cost=ACTION, attack=ATTACK),
            TurnStep(cost=ACTION, attack=ATTACK),
            TurnStep(cost=BONUS_ACTION, attack=ATTACK),
        ]
    )

    res = resolve_turn(
        ScriptedRandom([]),
        plan=plan,
        target_ac=10,
        budget_spec=TurnBudgetSpec(actions=2, bonus_actions=1),
    )

    assert res.attacks == (HIT, CRIT, HIT)


def test_resolve_turn_skips_conditional_step_when_condition_false(
    mocker: MockerFixture,
) -> None:
    _patch_attacks(mocker, HIT)
    plan = TurnPlan(
        steps=[
            TurnStep(cost=ACTION, attack=ATTACK),
            TurnStep(cost=BONUS_ACTION, attack=ATTACK, condition=HadCrit()),
        ]
    )

    res = resolve_turn(ScriptedRandom([]), plan=plan, target_ac=10)

    assert res.attacks == (HIT,)


def test_resolve_turn_executes_conditional_step_when_condition_true(
    mocker: MockerFixture,
) -> None:
    _patch_attacks(mocker, CRIT, HIT)
    plan = TurnPlan(
        steps=[
            TurnStep(cost=ACTION, attack=ATTACK),
            TurnStep(cost=BONUS_ACTION, attack=ATTACK, condition=HadCrit()),
        ]
    )

    res = resolve_turn(ScriptedRandom([]), plan=plan, target_ac=10)

    assert res.attacks == (CRIT, HIT)


def test_resolve_turn_skips_conditional_step_once_budget_is_spent(
    mocker: MockerFixture,
) -> None:
    _patch_attacks(mocker, CRIT)
    plan = TurnPlan(
        steps=[
            TurnStep(cost=BONUS_ACTION, name='Drink potion'),
            TurnStep(cost=ACTION, attack=ATTACK),
            TurnStep(cost=BONUS_ACTION, attack=ATTACK, condition=HadCrit()),
        ]
    )

    res = resolve_turn(ScriptedRandom([]), plan=plan, target_ac=10)

    assert res.attacks == (CRIT,)


def test_resolve_turn_executes_all_conditionals_when_met_and_affordable(
    mocker: MockerFixture,
) -> None:
    _patch_attacks(mocker, CRIT, CRIT, CRIT, CRIT)
    plan = TurnPlan(
        steps=[
            TurnStep(cost=ACTION, attack=ATTACK),
            TurnStep(cost=ACTION, attack=ATTACK, condition=HadHit()),
            TurnStep(
                cost=BONUS_ACTION,
                attack=ATTACK,
                condition=And(predicates=[HadHit(), HadCrit()]),
            ),
            TurnStep(cost=BONUS_ACTION, attack=ATTACK, condition=LastAttackWasCrit()),
        ]
    )

    res = resolve_turn(
        ScriptedRandom([]),
        plan=plan,
        target_ac=10,
        budget_spec=TurnBudgetSpec(actions=2, bonus_actions=2),
    )

    assert len(res.attacks) == 4


def test_resolve_turn_allows_optional_step_beyond_budget(
    mocker: MockerFixture,
) -> None:
    _patch_attacks(mocker, CRIT)
    plan = TurnPlan(
        steps=[
            TurnStep(cost=ACTION, attack=ATTACK),
            TurnStep(cost=BONUS_ACTION, attack=ATTACK, condition=HadCrit()),
        ]
    )

    # No bonus action at all: the conditional step is optional, so the plan is valid.
    res = resolve_turn(
        ScriptedRandom([]),
        plan=plan,
        target_ac=10,
        budget_spec=TurnBudgetSpec(actions=1, bonus_actions=0),
    )

    assert res.attacks == (CRIT,)


def test_resolve_turn_with_real_attacks_consumes_dice_in_step_order() -> None:
    plan = TurnPlan(
        steps=[
            TurnStep(cost=ACTION, attack=attack_profile(bonus=5, pool='1d6', flat=2)),
            TurnStep(
                cost=BONUS_ACTION,
                attack=attack_profile(bonus=5, pool='1d4', flat=0),
                condition=HadHit(),
            ),
        ]
    )
    # Action: d20=12 (hit vs AC 15), d6=3. Bonus action: d20=1 (miss).
    rng = ScriptedRandom([12, 3, 1])

    res = resolve_turn(rng, plan=plan, target_ac=15)

    assert [a.hit_outcome for a in res.attacks] == [HitOutcome.HIT, HitOutcome.MISS]
    assert res.total_damage == 5
    assert rng.remaining == 0


# --- Once-per-turn damage (Sneak Attack) -----------------------------------
# Dagger: d20 + 7 to hit vs AC 15, 1d4 + 4 damage, 2d6 Sneak Attack rider.
DAGGER_WITH_SNEAK_ATTACK = attack_profile(
    bonus=7, pool='1d4', flat=4, once_per_turn_damage=[sneak_attack()]
)
PLAIN_DAGGER = attack_profile(bonus=7, pool='1d4', flat=4)
DUAL_WIELD = TurnPlan(
    steps=[
        TurnStep(cost=ACTION, attack=DAGGER_WITH_SNEAK_ATTACK),
        TurnStep(cost=BONUS_ACTION, attack=DAGGER_WITH_SNEAK_ATTACK),
    ]
)


def _sneak_attack_damage(attack: AttackResult) -> int:
    return sum(
        c.amount
        for c in attack.damage_result.contributions
        if c.source == SNEAK_ATTACK_SOURCE
    )


def test_sneak_attack_applies_to_the_first_hit_only() -> None:
    # Main hand: d20=12 hit, d4=2, 2d6=3+4. Off hand: d20=15 hit, d4=1.
    rng = ScriptedRandom([12, 2, 3, 4, 15, 1])

    res = resolve_turn(rng, plan=DUAL_WIELD, target_ac=15)

    assert [_sneak_attack_damage(a) for a in res.attacks] == [7, 0]
    assert res.total_damage == (2 + 4 + 7) + (1 + 4)
    assert rng.remaining == 0


def test_sneak_attack_moves_to_the_off_hand_when_the_main_hand_misses() -> None:
    # Main hand: d20=3 miss. Off hand: d20=15 hit, d4=1, 2d6=6+6.
    rng = ScriptedRandom([3, 15, 1, 6, 6])

    res = resolve_turn(rng, plan=DUAL_WIELD, target_ac=15)

    assert [_sneak_attack_damage(a) for a in res.attacks] == [0, 12]
    assert rng.remaining == 0


def test_attack_without_the_rider_does_not_spend_it() -> None:
    plan = TurnPlan(
        steps=[
            TurnStep(cost=ACTION, attack=PLAIN_DAGGER),
            TurnStep(cost=BONUS_ACTION, attack=DAGGER_WITH_SNEAK_ATTACK),
        ]
    )
    # Plain dagger hits (d20=12, d4=2); then the sneaky dagger hits with the rider.
    rng = ScriptedRandom([12, 2, 15, 1, 2, 2])

    res = resolve_turn(rng, plan=plan, target_ac=15)

    assert [_sneak_attack_damage(a) for a in res.attacks] == [0, 4]
    assert rng.remaining == 0


def test_crit_doubles_sneak_attack_dice() -> None:
    # Main hand: natural 20, d4 x2 = 1+1, 2d6 x2 = 2+2+2+2. Off hand misses.
    rng = ScriptedRandom([20, 1, 1, 2, 2, 2, 2, 2])

    res = resolve_turn(rng, plan=DUAL_WIELD, target_ac=15)

    assert [_sneak_attack_damage(a) for a in res.attacks] == [8, 0]
    assert rng.remaining == 0


def test_sneak_attack_is_available_again_next_turn() -> None:
    single = TurnPlan(steps=[TurnStep(cost=ACTION, attack=DAGGER_WITH_SNEAK_ATTACK)])
    # Two turns, each: d20=12 hit, d4=1, 2d6=1+1.
    rng = ScriptedRandom([12, 1, 1, 1] * 2)

    sim = simulate_turns(rng, single, target_ac=15, n_turns=2)

    assert [_sneak_attack_damage(t.attacks[0]) for t in sim.turns] == [2, 2]
    assert rng.remaining == 0


# --- Several attack rolls for one cost (e.g. Eldritch Blast's beams) --------
# Each roll: d20 + 7 to hit vs AC 15, then 1d4 + 4 (and 2d6 Sneak Attack when
# the rider is listed and unspent).
THREE_ROLLS = TurnStep(cost=ACTION, attack=PLAIN_DAGGER, attack_count=3)


def test_a_multi_roll_step_pays_once_and_rolls_each_attack_in_order() -> None:
    plan = TurnPlan(
        steps=[THREE_ROLLS, TurnStep(cost=BONUS_ACTION, attack=PLAIN_DAGGER)]
    )
    # Rolls: hit (d4=1), miss, crit (d4 x2 = 2+3); then the bonus action: hit, d4=4.
    rng = ScriptedRandom([12, 1, 3, 20, 2, 3, 15, 4])

    res = resolve_turn(rng, plan=plan, target_ac=15)

    assert [a.hit_outcome for a in res.attacks] == [
        HitOutcome.HIT,
        HitOutcome.MISS,
        HitOutcome.CRIT,
        HitOutcome.HIT,
    ]
    assert [a.total_damage for a in res.attacks] == [5, 0, 9, 8]
    assert rng.remaining == 0


def test_a_multi_roll_step_needs_only_its_one_cost_in_the_budget() -> None:
    plan = TurnPlan(steps=[THREE_ROLLS, TurnStep(cost=ACTION, attack=PLAIN_DAGGER)])

    with pytest.raises(
        TurnPlanValidationError, match='TurnPlan requires 2 actions but budget has 1'
    ):
        resolve_turn(ScriptedRandom([]), plan=plan, target_ac=15)


def test_once_per_turn_damage_goes_to_the_first_roll_that_hits_within_a_step() -> None:
    plan = TurnPlan(
        steps=[TurnStep(cost=ACTION, attack=DAGGER_WITH_SNEAK_ATTACK, attack_count=3)]
    )
    # Miss; hit (d4=2, 2d6=5+6); hit (d4=3, no Sneak Attack dice).
    rng = ScriptedRandom([3, 12, 2, 5, 6, 15, 3])

    res = resolve_turn(rng, plan=plan, target_ac=15)

    assert [_sneak_attack_damage(a) for a in res.attacks] == [0, 11, 0]
    assert rng.remaining == 0


def test_a_conditional_multi_roll_step_is_checked_once_before_its_rolls() -> None:
    follow_up = TurnStep(
        cost=BONUS_ACTION, attack=PLAIN_DAGGER, condition=HadHit(), attack_count=2
    )
    plan = TurnPlan(steps=[TurnStep(cost=ACTION, attack=PLAIN_DAGGER), follow_up])

    # The opening attack misses: the whole step is skipped, no roll is made.
    skipped = resolve_turn(ScriptedRandom([3]), plan=plan, target_ac=15)
    # It hits: both rolls happen, though the first of them misses.
    rng = ScriptedRandom([12, 1, 2, 15, 4])
    made = resolve_turn(rng, plan=plan, target_ac=15)

    assert len(skipped.attacks) == 1
    assert [a.hit_outcome for a in made.attacks] == [
        HitOutcome.HIT,
        HitOutcome.MISS,
        HitOutcome.HIT,
    ]
    assert rng.remaining == 0


def test_an_unaffordable_conditional_multi_roll_step_is_skipped_whole() -> None:
    extra = TurnStep(
        cost=ACTION, attack=PLAIN_DAGGER, condition=HadHit(), attack_count=3
    )
    plan = TurnPlan(steps=[TurnStep(cost=ACTION, attack=PLAIN_DAGGER), extra])
    rng = ScriptedRandom([12, 1])

    res = resolve_turn(rng, plan=plan, target_ac=15)

    assert len(res.attacks) == 1
    assert rng.remaining == 0
