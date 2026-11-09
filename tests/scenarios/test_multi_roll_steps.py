"""
A step with several attack rolls for one cost (S8; e.g. Eldritch Blast's
beams) behaves exactly like that many single-roll steps, apart from the cost.
"""

from bg3sim.domain.defenses import DamageDefenses
from bg3sim.domain.turns import (
    ActionCost,
    ActionType,
    TurnBudgetSpec,
    TurnPlan,
    TurnStep,
)
from bg3sim.domain.types import DamageType
from bg3sim.engine.rng import RNG
from bg3sim.engine.simulation import simulate_turns
from bg3sim.reporting.aggregate import mean_damage_by_source
from bg3sim.reporting.metrics import TurnSimulationMetrics
from bg3sim.scenarios.sweep import sweep_ac_seeded
from tests.support import attack_profile, sneak_attack

ACTION = ActionCost(ActionType.ACTION)
# 1d10 force per beam, +5 to hit; Sneak Attack listed to exercise the rider.
BEAM = attack_profile(
    bonus=5,
    pool='1d10',
    flat=0,
    damage_type=DamageType.FORCE,
    once_per_turn_damage=[sneak_attack()],
)
THREE_BEAMS = TurnPlan(steps=[TurnStep(cost=ACTION, attack=BEAM, attack_count=3)])
THREE_STEPS = TurnPlan(steps=[TurnStep(cost=ACTION, attack=BEAM)] * 3)
ONE_ACTION = TurnBudgetSpec(actions=1, bonus_actions=0)
THREE_ACTIONS = TurnBudgetSpec(actions=3, bonus_actions=0)


def test_three_rolls_for_one_action_equal_three_single_attacks() -> None:
    beams = simulate_turns(RNG(seed=7), THREE_BEAMS, 14, 500, ONE_ACTION)
    singles = simulate_turns(RNG(seed=7), THREE_STEPS, 14, 500, THREE_ACTIONS)

    assert beams.turns == singles.turns
    assert all(len(turn.attacks) == 3 for turn in beams.turns)


def test_metrics_count_every_roll_as_an_attack() -> None:
    beams = simulate_turns(RNG(seed=8), THREE_BEAMS, 14, 400, ONE_ACTION)
    metrics = TurnSimulationMetrics.from_result(beams)

    assert len(beams.all_attacks) == 1_200
    hits = sum(1 for a in beams.all_attacks if a.total_damage > 0)
    assert metrics.hit_rate == hits / 1_200
    assert metrics == TurnSimulationMetrics.from_result(
        simulate_turns(RNG(seed=8), THREE_STEPS, 14, 400, THREE_ACTIONS)
    )


def test_each_roll_applies_the_targets_defenses() -> None:
    resistant = DamageDefenses(resistances={DamageType.FORCE})

    beams = simulate_turns(RNG(seed=9), THREE_BEAMS, 14, 300, ONE_ACTION, resistant)
    singles = simulate_turns(
        RNG(seed=9), THREE_STEPS, 14, 300, THREE_ACTIONS, resistant
    )

    assert beams.turns == singles.turns
    assert mean_damage_by_source(beams) == mean_damage_by_source(singles)
    assert any(
        c.source.name == 'Resistance: force'
        for a in beams.all_attacks
        for c in a.damage_result.contributions
    )


def test_seeded_sweeps_accept_multi_roll_steps() -> None:
    beams = sweep_ac_seeded(5, THREE_BEAMS, [12, 18], 200, ONE_ACTION)
    singles = sweep_ac_seeded(5, THREE_STEPS, [12, 18], 200, THREE_ACTIONS)

    assert beams == singles
