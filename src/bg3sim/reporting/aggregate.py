from collections import defaultdict

from bg3sim.domain.sources import SourceRef
from bg3sim.domain.types import DamageType
from bg3sim.engine.simulation import TurnsSimResult


def total_damage_by_source(sim: TurnsSimResult) -> dict[SourceRef, int]:
    acc: dict[SourceRef, int] = defaultdict(int)

    for turn in sim.turns:
        for attack in turn.attacks:
            for c in attack.damage_result.contributions:
                acc[c.source] += c.amount

    return dict(acc)


def max_single_turn_damage_by_source(sim: TurnsSimResult) -> dict[SourceRef, int]:
    """
    For each source, compute the max amount contributed in any single turn.
    """
    best: dict[SourceRef, int] = defaultdict(int)

    for turn in sim.turns:
        per_turn: dict[SourceRef, int] = defaultdict(int)
        for attack in turn.attacks:
            for c in attack.damage_result.contributions:
                per_turn[c.source] += c.amount

        for src, amt in per_turn.items():
            if amt > best[src]:
                best[src] = amt

    return dict(best)


def total_damage_by_type(sim: TurnsSimResult) -> dict[DamageType, int]:
    acc: dict[DamageType, int] = defaultdict(int)

    for turn in sim.turns:
        for attack in turn.attacks:
            for c in attack.damage_result.contributions:
                acc[c.damage_type] += c.amount

    return dict(acc)
