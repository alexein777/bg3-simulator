from collections.abc import Callable, Iterable
from dataclasses import dataclass

from bg3sim.domain.random_source import RandomSource
from bg3sim.domain.turns import TurnBudgetSpec, TurnPlan
from bg3sim.engine.rng import RNG
from bg3sim.engine.simulation import TurnsSimResult, simulate_turns
from bg3sim.reporting.metrics import TurnSimulationMetrics
from bg3sim.scenarios.exceptions import ScenarioLookupError, ScenarioValidationError


@dataclass(frozen=True, slots=True)
class SweepRow:
    ac: int
    result: TurnsSimResult
    metrics: TurnSimulationMetrics

    @classmethod
    def get_by_ac(cls, rows: Iterable['SweepRow'], ac: int) -> 'SweepRow':
        for row in rows:
            if row.ac == ac:
                return row

        raise ScenarioLookupError(f'No row found for AC {ac}')


def sweep_ac(
    rng: RandomSource,
    plan: TurnPlan,
    ac_range: Iterable[int],
    n_turns: int,
    budget_spec: TurnBudgetSpec = TurnBudgetSpec(),
) -> list[SweepRow]:
    """
    Simulate ``plan`` against each AC in ``ac_range``, in the given order.

    All ACs draw from the same ``rng`` stream, so a row's numbers depend on the
    ACs simulated before it. ``sweep_ac_seeded`` gives each AC its own stream.
    """
    return _sweep(lambda: rng, plan, ac_range, n_turns, budget_spec)


def sweep_ac_seeded(
    seed: int | None,
    plan: TurnPlan,
    ac_range: Iterable[int],
    n_turns: int,
    budget_spec: TurnBudgetSpec = TurnBudgetSpec(),
) -> list[SweepRow]:
    """
    Simulate ``plan`` against each AC in ``ac_range``, each from a fresh
    ``RNG(seed)`` (roadmap decision D4).

    A row is exactly what ``simulate_turns(RNG(seed), ...)`` gives at that AC,
    whichever other ACs are swept. With ``seed=None`` every AC gets its own
    unseeded stream.
    """
    return _sweep(lambda: RNG(seed=seed), plan, ac_range, n_turns, budget_spec)


def _sweep(
    rng_for_next_ac: Callable[[], RandomSource],
    plan: TurnPlan,
    ac_range: Iterable[int],
    n_turns: int,
    budget_spec: TurnBudgetSpec,
) -> list[SweepRow]:
    ac_values = list(ac_range)
    if not ac_values:
        raise ScenarioValidationError('AC range cannot be empty')

    if min(ac_values) <= 0:
        raise ScenarioValidationError('AC values must be positive integers')

    if n_turns <= 0:
        raise ScenarioValidationError('Number of turns must be a positive integer')

    rows = []
    for ac in ac_values:
        sim_res = simulate_turns(
            rng_for_next_ac(),
            plan=plan,
            target_ac=ac,
            n_turns=n_turns,
            budget_spec=budget_spec,
        )
        rows.append(
            SweepRow(
                ac=ac,
                result=sim_res,
                metrics=TurnSimulationMetrics.from_result(sim_res),
            )
        )

    return rows
