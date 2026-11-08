from bg3sim.domain.attacks import AttackResult
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.turns import TurnResult
from bg3sim.domain.types import DamageType
from bg3sim.engine.simulation import TurnsSimResult
from bg3sim.reporting.aggregate import (
    max_single_turn_damage_by_source,
    mean_damage_by_source,
    total_damage_by_source,
    total_damage_by_type,
)
from tests.support import attack_result, source

SWORD = source('Sword', SourceKind.WEAPON)
SMITE = source('Smite', SourceKind.CLASS_FEATURE)


def _hit(
    src: SourceRef, amount: int, damage_type: DamageType = DamageType.SLASHING
) -> AttackResult:
    return attack_result(amount, damage_source=src, damage_type=damage_type)


def test_total_damage_by_source_sums_across_turns() -> None:
    sim = TurnsSimResult(
        turns=[
            TurnResult(attacks=[_hit(SWORD, 5), _hit(SMITE, 8, DamageType.RADIANT)]),
            TurnResult(attacks=[_hit(SWORD, 7)]),
        ]
    )

    assert total_damage_by_source(sim) == {SWORD: 12, SMITE: 8}


def test_mean_damage_by_source_divides_by_every_turn() -> None:
    sim = TurnsSimResult(
        turns=[
            TurnResult(attacks=[_hit(SWORD, 5), _hit(SMITE, 8, DamageType.RADIANT)]),
            TurnResult(attacks=[_hit(SWORD, 7)]),
            TurnResult(),
            TurnResult(attacks=[_hit(SWORD, 0)]),
        ]
    )

    assert mean_damage_by_source(sim) == {SWORD: 3.0, SMITE: 2.0}


def test_max_single_turn_damage_by_source_sums_within_a_turn() -> None:
    sim = TurnsSimResult(
        turns=[
            TurnResult(attacks=[_hit(SWORD, 5)]),
            TurnResult(attacks=[_hit(SWORD, 6), _hit(SWORD, 4)]),
            TurnResult(attacks=[_hit(SWORD, 9)]),
        ]
    )

    assert max_single_turn_damage_by_source(sim) == {SWORD: 10}


def test_total_damage_by_type() -> None:
    sim = TurnsSimResult(
        turns=[
            TurnResult(
                attacks=[
                    _hit(SWORD, 6),
                    _hit(SMITE, 8, DamageType.RADIANT),
                    _hit(SWORD, 3),
                ]
            )
        ]
    )

    assert total_damage_by_type(sim) == {DamageType.SLASHING: 9, DamageType.RADIANT: 8}


def test_aggregates_ignore_turns_without_damage() -> None:
    sim = TurnsSimResult(turns=[TurnResult(), TurnResult(attacks=[attack_result(0)])])

    assert total_damage_by_source(sim) == {}
    assert max_single_turn_damage_by_source(sim) == {}
    assert total_damage_by_type(sim) == {}
