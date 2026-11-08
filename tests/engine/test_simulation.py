import pytest

from bg3sim.domain.exceptions import TurnPlanValidationError
from bg3sim.domain.turns import TurnBudgetSpec, TurnResult
from bg3sim.engine.exceptions import SimulationParameterError
from bg3sim.engine.rng import RNG
from bg3sim.engine.simulation import TurnsSimResult, iter_turns, simulate_turns
from tests.support import ScriptedRandom, action_and_bonus_action_plan, attack_result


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


def test_iter_turns_yields_the_turns_of_simulate_turns() -> None:
    plan, budget = action_and_bonus_action_plan()

    turns = iter_turns(RNG(seed=9), plan, target_ac=14, n_turns=50, budget_spec=budget)

    assert list(turns) == list(
        simulate_turns(RNG(seed=9), plan, 14, n_turns=50, budget_spec=budget).turns
    )


@pytest.mark.parametrize(
    ('target_ac', 'n_turns', 'budget', 'error', 'message'),
    [
        (14, 0, TurnBudgetSpec(), SimulationParameterError, 'n_turns must be positive'),
        (0, 5, TurnBudgetSpec(), SimulationParameterError, 'Target AC must be'),
        (14, 5, TurnBudgetSpec(bonus_actions=0), TurnPlanValidationError, 'bonus'),
    ],
)
def test_iter_turns_checks_its_inputs_before_the_first_turn(
    target_ac: int,
    n_turns: int,
    budget: TurnBudgetSpec,
    error: type[Exception],
    message: str,
) -> None:
    plan, _ = action_and_bonus_action_plan()
    rng = ScriptedRandom([])  # any draw would fail the test

    with pytest.raises(error, match=message):
        iter_turns(rng, plan, target_ac, n_turns, budget)
