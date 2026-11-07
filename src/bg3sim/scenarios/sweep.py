from dataclasses import dataclass
from typing import Iterable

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
    rng: RNG,
    plan: TurnPlan,
    ac_range: Iterable[int],
    n_turns: int,
    budget_spec: TurnBudgetSpec = TurnBudgetSpec(),
) -> list[SweepRow]:
    ac_values = list(ac_range)  # iterate once: ac_range may be a generator
    if not ac_values:
        raise ScenarioValidationError('AC range cannot be empty')

    if min(ac_values) <= 0:
        raise ScenarioValidationError('AC values must be positive integers')

    if n_turns <= 0:
        raise ScenarioValidationError('Number of turns must be a positive integer')

    rows = []
    for ac in ac_values:
        sim_res = simulate_turns(
            rng, plan=plan, target_ac=ac, n_turns=n_turns, budget_spec=budget_spec
        )
        metrics = TurnSimulationMetrics(sim_res).calculate()
        row = SweepRow(ac=ac, result=sim_res, metrics=metrics)
        rows.append(row)

    return rows
