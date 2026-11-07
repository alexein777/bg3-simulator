import pytest

from bg3sim.domain.turns import TurnResult
from bg3sim.engine.exceptions import SimulationParameterError
from bg3sim.engine.rng import RNG
from bg3sim.engine.simulation import TurnsSimResult, simulate_turns
from tests.support import action_and_bonus_action_plan, attack_result


def test_turns_sim_result_requires_at_least_one_turn() -> None:
    with pytest.raises(
        SimulationParameterError, match='TurnsSimResult requires at least one turn'
    ):
        TurnsSimResult(turns=[])


def test_turns_sim_result_flattens_damage_and_attacks() -> None:
    a, b, c = attack_result(4), attack_result(0), attack_result(9)
    sim = TurnsSimResult(turns=[TurnResult(attacks=[a, b]), TurnResult(attacks=[c])])

    assert sim.turns == (TurnResult(attacks=[a, b]), TurnResult(attacks=[c]))
    assert sim.damage_per_turn == [4, 9]
    assert sim.all_attacks == [a, b, c]


def test_simulate_turns_rejects_non_positive_turn_count() -> None:
    plan, _ = action_and_bonus_action_plan()
    with pytest.raises(SimulationParameterError, match='n_turns must be positive'):
        simulate_turns(rng=RNG(seed=1), plan=plan, target_ac=10, n_turns=0)


def test_simulate_turns_runs_requested_turns_reproducibly() -> None:
    plan, budget = action_and_bonus_action_plan()

    sim1 = simulate_turns(
        RNG(seed=123), plan, target_ac=14, n_turns=200, budget_spec=budget
    )
    sim2 = simulate_turns(
        RNG(seed=123), plan, target_ac=14, n_turns=200, budget_spec=budget
    )

    assert len(sim1.turns) == 200
    assert all(len(turn.attacks) == 2 for turn in sim1.turns)
    assert sim1 == sim2
