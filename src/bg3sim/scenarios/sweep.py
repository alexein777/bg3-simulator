from collections.abc import Iterable
from concurrent.futures import Executor
from dataclasses import dataclass

from bg3sim.domain.defenses import DamageDefenses
from bg3sim.domain.random_source import RandomSource
from bg3sim.domain.saves import SaveBonuses
from bg3sim.domain.turns import TurnBudgetSpec, TurnPlan
from bg3sim.engine.rng import RNG
from bg3sim.engine.simulation import TurnsSimResult, iter_turns, simulate_turns
from bg3sim.reporting.metrics import TurnSimulationMetrics, TurnStats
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


@dataclass(frozen=True, slots=True)
class AcMetricsRow:
    """One AC of ``sweep_ac_seeded``: its metrics, without the turn results."""

    ac: int
    metrics: TurnSimulationMetrics


def sweep_ac(
    rng: RandomSource,
    plan: TurnPlan,
    ac_range: Iterable[int],
    n_turns: int,
    budget_spec: TurnBudgetSpec = TurnBudgetSpec(),
    defenses: DamageDefenses = DamageDefenses(),
    save_bonuses: SaveBonuses = SaveBonuses(),
) -> list[SweepRow]:
    """
    Simulate ``plan`` against each AC in ``ac_range``, in the given order. The
    target has the same ``defenses`` (none by default) and ``save_bonuses``
    (+0 by default) at every AC.

    All ACs draw from the same ``rng`` stream, so a row's numbers depend on the
    ACs simulated before it. ``sweep_ac_seeded`` gives each AC its own stream.
    """
    rows = []
    for ac in _validated_ac_values(ac_range, n_turns):
        sim_res = simulate_turns(
            rng,
            plan=plan,
            target_ac=ac,
            n_turns=n_turns,
            budget_spec=budget_spec,
            defenses=defenses,
            save_bonuses=save_bonuses,
        )
        rows.append(
            SweepRow(
                ac=ac,
                result=sim_res,
                metrics=TurnSimulationMetrics.from_result(sim_res),
            )
        )

    return rows


def sweep_ac_seeded(
    seed: int | None,
    plan: TurnPlan,
    ac_range: Iterable[int],
    n_turns: int,
    budget_spec: TurnBudgetSpec = TurnBudgetSpec(),
    executor: Executor | None = None,
    defenses: DamageDefenses = DamageDefenses(),
    save_bonuses: SaveBonuses = SaveBonuses(),
) -> list[AcMetricsRow]:
    """
    Simulate ``plan`` against each AC in ``ac_range``, each from a fresh
    ``RNG(seed)`` (roadmap decision D4). Rows keep the order of ``ac_range``.
    The target has the same ``defenses`` (none by default) and
    ``save_bonuses`` (+0 by default) at every AC.

    A row's metrics are exactly those of ``simulate_turns(RNG(seed), ...)`` at
    that AC, whichever other ACs are swept. With ``seed=None`` every AC gets
    its own unseeded stream.

    No AC depends on another, so an ``executor`` (such as a process pool) can
    simulate them in parallel with the same results. Each job sends back only
    its metrics: pickling a full ``TurnsSimResult`` costs more than simulating
    it.
    """
    jobs = [
        _AcJob(
            seed=seed,
            plan=plan,
            ac=ac,
            n_turns=n_turns,
            budget_spec=budget_spec,
            defenses=defenses,
            save_bonuses=save_bonuses,
        )
        for ac in _validated_ac_values(ac_range, n_turns)
    ]
    if executor is None:
        return [_simulate_ac(job) for job in jobs]

    return list(executor.map(_simulate_ac, jobs))


def prepare_worker() -> None:
    """
    Do nothing. Submitting this to a new worker process makes it import this
    module, and so the engine, before its first sweep job arrives.
    """


@dataclass(frozen=True, slots=True)
class _AcJob:
    """Everything one ``sweep_ac_seeded`` AC needs, picklable for a worker."""

    seed: int | None
    plan: TurnPlan
    ac: int
    n_turns: int
    budget_spec: TurnBudgetSpec
    defenses: DamageDefenses
    save_bonuses: SaveBonuses


def _simulate_ac(job: _AcJob) -> AcMetricsRow:
    turns = iter_turns(
        RNG(seed=job.seed),
        plan=job.plan,
        target_ac=job.ac,
        n_turns=job.n_turns,
        budget_spec=job.budget_spec,
        defenses=job.defenses,
        save_bonuses=job.save_bonuses,
    )
    return AcMetricsRow(ac=job.ac, metrics=TurnStats.of(turns).metrics())


def _validated_ac_values(ac_range: Iterable[int], n_turns: int) -> list[int]:
    ac_values = list(ac_range)
    if not ac_values:
        raise ScenarioValidationError('AC range cannot be empty')

    if min(ac_values) <= 0:
        raise ScenarioValidationError('AC values must be positive integers')

    if n_turns <= 0:
        raise ScenarioValidationError('Number of turns must be a positive integer')

    return ac_values
