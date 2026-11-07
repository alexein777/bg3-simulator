"""Sneak Attack over many seeded turns matches its analytic expectation."""

import pytest

from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.turns import (
    ActionCost,
    ActionType,
    TurnBudgetSpec,
    TurnPlan,
    TurnStep,
)
from bg3sim.domain.types import RollMode
from bg3sim.engine.rng import RNG
from bg3sim.engine.simulation import simulate_turns
from bg3sim.reporting.aggregate import total_damage_by_source
from tests.support import SNEAK_ATTACK_SOURCE, attack_profile, sneak_attack


def test_sneak_attack_per_turn_matches_the_first_hit_expectation() -> None:
    # Thief making three dagger attacks with advantage: d20 + 7 vs AC 16 hits on
    # a natural 9+, and every dagger can deliver the 2d6 Sneak Attack.
    dagger = attack_profile(
        bonus=7,
        pool='1d4',
        flat=4,
        spec=D20TestSpec(mode=RollMode.ADVANTAGE),
        once_per_turn_damage=[sneak_attack()],
    )
    plan = TurnPlan(
        steps=[
            TurnStep(cost=ActionCost(ActionType.ACTION), attack=dagger),
            TurnStep(cost=ActionCost(ActionType.BONUS_ACTION), attack=dagger),
            TurnStep(cost=ActionCost(ActionType.BONUS_ACTION), attack=dagger),
        ]
    )
    n_turns = 40_000

    sim = simulate_turns(
        RNG(seed=2026),
        plan,
        target_ac=16,
        n_turns=n_turns,
        budget_spec=TurnBudgetSpec(actions=1, bonus_actions=2),
    )

    p_hit = 1 - (8 / 20) ** 2  # advantage: at least one die shows 9+
    p_crit = 1 - (19 / 20) ** 2  # advantage: at least one natural 20
    p_any_hit = 1 - (1 - p_hit) ** 3
    # 2d6 averages 7; the first hit is a crit with probability p_crit / p_hit,
    # and a crit doubles the dice.
    expected_per_turn = 7 * p_any_hit * (1 + p_crit / p_hit)  # ~7.78

    observed = total_damage_by_source(sim)[SNEAK_ATTACK_SOURCE] / n_turns

    assert observed == pytest.approx(expected_per_turn, rel=0.015)
    assert all(
        sum(
            1
            for attack in turn.attacks
            for c in attack.damage_result.contributions
            if c.source == SNEAK_ATTACK_SOURCE
        )
        <= 1
        for turn in sim.turns
    )
