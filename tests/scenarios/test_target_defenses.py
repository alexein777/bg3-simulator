"""
A target's resistances, vulnerabilities and immunities across the engine: one
attack, a turn, a run and AC sweeps. The rule itself is unit-tested in
tests/engine/test_defenses.py.
"""

from bg3sim.domain.attacks import AttackRollResult
from bg3sim.domain.defenses import DamageDefenses
from bg3sim.domain.turns import (
    ActionCost,
    ActionType,
    TurnBudgetSpec,
    TurnPlan,
    TurnStep,
)
from bg3sim.domain.types import DamageType
from bg3sim.engine.attack import resolve_attack
from bg3sim.engine.rng import RNG
from bg3sim.engine.simulation import iter_turns, simulate_turns
from bg3sim.engine.turn import resolve_turn
from bg3sim.reporting.metrics import TurnSimulationMetrics
from bg3sim.scenarios.sweep import sweep_ac, sweep_ac_seeded
from tests.support import (
    InlineExecutor,
    ScriptedRandom,
    action_and_bonus_action_plan,
    attack_profile,
    sneak_attack,
)

PIERCING = DamageType.PIERCING
# d20 + 8 to hit, 1d6 + 2 piercing, and 2d6 piercing Sneak Attack.
SNEAKY_SHORTSWORD = attack_profile(
    bonus=8,
    pool='1d6',
    flat=2,
    damage_type=PIERCING,
    once_per_turn_damage=[sneak_attack()],
)
RESISTANT = DamageDefenses(resistances={PIERCING})
VULNERABLE = DamageDefenses(vulnerabilities={PIERCING})
IMMUNE = DamageDefenses(immunities={PIERCING})

# The rapier plan deals only piercing damage.
PLAN, BUDGET = action_and_bonus_action_plan()


def test_an_attack_rolls_the_same_dice_and_then_applies_the_defenses() -> None:
    rng = ScriptedRandom([12, 5, 3, 4])  # d20, 1d6, then 2d6 Sneak Attack

    res = resolve_attack(rng, SNEAKY_SHORTSWORD, target_ac=15, defenses=RESISTANT)

    # Its own 5 + 2 = 7 -> 3; Sneak Attack is its own instance, 7 -> 3. As
    # one instance, 14 would have made 7.
    assert [(c.source.name, c.amount) for c in res.damage_result.contributions] == [
        ('Weapon', 7),
        ('Resistance: piercing', -4),
        ('Sneak Attack', 7),
        ('Resistance: piercing', -4),
    ]
    assert res.total_damage == 6
    assert rng.remaining == 0


def test_an_immune_target_still_uses_up_sneak_attack_on_the_first_hit() -> None:
    step = TurnStep(cost=ActionCost(ActionType.ACTION), attack=SNEAKY_SHORTSWORD)
    plan = TurnPlan(steps=[step, step])
    # Hit: 1d6 and 2d6 Sneak Attack. Hit: 1d6 only, as Sneak Attack is spent.
    rng = ScriptedRandom([15, 3, 2, 2, 15, 4])

    turn = resolve_turn(
        rng, plan, target_ac=15, budget_spec=TurnBudgetSpec(actions=2), defenses=IMMUNE
    )

    assert [a.total_damage for a in turn.attacks] == [0, 0]
    assert rng.remaining == 0


def _totals(defenses: DamageDefenses) -> tuple[list[int], list[AttackRollResult]]:
    run = simulate_turns(
        RNG(seed=11), PLAN, 14, n_turns=300, budget_spec=BUDGET, defenses=defenses
    )
    outcomes = [a.attack_roll_result for a in run.all_attacks]
    return run.damage_per_turn, outcomes


def test_defenses_change_only_damage_never_the_dice_a_seeded_run_rolls() -> None:
    plain, plain_rolls = _totals(DamageDefenses())
    doubled, doubled_rolls = _totals(VULNERABLE)
    immune, immune_rolls = _totals(IMMUNE)
    resisted, _ = _totals(RESISTANT)
    cancelled, _ = _totals(
        DamageDefenses(resistances={PIERCING}, vulnerabilities={PIERCING})
    )
    other_type, _ = _totals(DamageDefenses(immunities={DamageType.FIRE}))

    assert doubled_rolls == immune_rolls == plain_rolls
    assert doubled == [2 * damage for damage in plain]
    assert immune == [0] * len(plain)
    assert cancelled == plain
    assert other_type == plain
    # Each attack is halved separately, so a turn loses up to a point per attack.
    assert all(
        damage // 2 - 1 <= half <= damage // 2
        for damage, half in zip(plain, resisted, strict=True)
    )
    assert resisted != [damage // 2 for damage in plain]


def test_iter_turns_applies_the_defenses_too() -> None:
    turns = iter_turns(RNG(seed=4), PLAN, 14, 40, BUDGET, defenses=VULNERABLE)

    assert list(turns) == list(
        simulate_turns(RNG(seed=4), PLAN, 14, 40, BUDGET, defenses=VULNERABLE).turns
    )


def test_sweeps_apply_the_same_defenses_at_every_ac() -> None:
    plain = sweep_ac_seeded(3, PLAN, [12, 18], n_turns=100, budget_spec=BUDGET)
    executor = InlineExecutor()

    doubled = sweep_ac_seeded(
        3, PLAN, [12, 18], 100, BUDGET, executor=executor, defenses=VULNERABLE
    )
    streamed = sweep_ac(RNG(seed=3), PLAN, [12], 100, BUDGET, defenses=IMMUNE)

    assert executor.submitted == 2
    assert [row.metrics.total_damage for row in doubled] == [
        2 * row.metrics.total_damage for row in plain
    ]
    assert [row.metrics.hit_rate for row in doubled] == [
        row.metrics.hit_rate for row in plain
    ]
    assert streamed[0].metrics == TurnSimulationMetrics.from_result(
        simulate_turns(RNG(seed=3), PLAN, 12, 100, BUDGET, defenses=IMMUNE)
    )
    assert streamed[0].metrics.total_damage == 0
