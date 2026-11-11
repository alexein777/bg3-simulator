from collections import defaultdict
from collections.abc import Iterator

from bg3sim.domain.damages import DamageContribution
from bg3sim.domain.sources import SourceRef
from bg3sim.domain.turns import TurnResult
from bg3sim.domain.types import DamageType
from bg3sim.engine.simulation import TurnsSimResult


def _contributions(turn: TurnResult) -> Iterator[DamageContribution]:
    """Every damage contribution of a turn: its attacks', then its saves'."""
    for attack in turn.attacks:
        yield from attack.damage_result.contributions
    for save in turn.saves:
        yield from save.damage_result.contributions


def total_damage_by_source(sim: TurnsSimResult) -> dict[SourceRef, int]:
    """Total damage contributed by each source across the whole run."""
    acc: dict[SourceRef, int] = defaultdict(int)

    for turn in sim.turns:
        for c in _contributions(turn):
            acc[c.source] += c.amount

    return dict(acc)


def mean_damage_by_source(sim: TurnsSimResult) -> dict[SourceRef, float]:
    """Mean damage per turn contributed by each source (sums to the mean DPR)."""
    n_turns = len(sim.turns)
    return {src: total / n_turns for src, total in total_damage_by_source(sim).items()}


def max_single_turn_damage_by_source(sim: TurnsSimResult) -> dict[SourceRef, int]:
    """For each source, the most damage it contributed in any single turn."""
    best: dict[SourceRef, int] = defaultdict(int)

    for turn in sim.turns:
        per_turn: dict[SourceRef, int] = defaultdict(int)
        for c in _contributions(turn):
            per_turn[c.source] += c.amount

        for src, amt in per_turn.items():
            best[src] = max(best[src], amt)

    return dict(best)


def total_damage_by_type(sim: TurnsSimResult) -> dict[DamageType, int]:
    """Total damage of each damage type across the whole run."""
    acc: dict[DamageType, int] = defaultdict(int)

    for turn in sim.turns:
        for c in _contributions(turn):
            acc[c.damage_type] += c.amount

    return dict(acc)
