import pytest

from bg3sim.domain.attacks import AttackResult
from bg3sim.domain.damages import DamageContribution, DamageResult
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.turns import TurnResult
from bg3sim.domain.types import HitOutcome
from bg3sim.engine.simulation import TurnsSimResult
from bg3sim.reporting.aggregate import (
    max_single_turn_damage_by_source,
    total_damage_by_source,
    total_damage_by_type,
)


def _make_attack(source: SourceRef, amount: int, damage_type: str) -> AttackResult:
    contrib = DamageContribution(source=source, damage_type=damage_type, amount=amount)
    dmg = DamageResult(total=amount, contributions=[contrib])
    return AttackResult(hit_outcome=HitOutcome.HIT, damage_result=dmg)


def test_total_damage_by_source_sums_across_turns():
    s1 = SourceRef(kind=SourceKind.WEAPON, name='Sword')
    s2 = SourceRef(kind=SourceKind.CLASS_FEATURE, name='Smite')

    turn1 = TurnResult(
        attacks=[
            _make_attack(s1, 5, 'slashing'),
            _make_attack(s2, 8, 'radiant'),
        ]
    )
    turn2 = TurnResult(
        attacks=[
            _make_attack(s1, 7, 'slashing'),
        ]
    )

    sim = TurnsSimResult(turns=[turn1, turn2])

    result = total_damage_by_source(sim)

    assert result[s1] == 12  # 5 + 7
    assert result[s2] == 8


def test_max_single_turn_damage_by_source():
    s = SourceRef(kind=SourceKind.WEAPON, name='Sword')

    turn1 = TurnResult(attacks=[_make_attack(s, 5, 'slashing')])
    turn2 = TurnResult(attacks=[_make_attack(s, 9, 'slashing')])
    turn3 = TurnResult(attacks=[_make_attack(s, 4, 'slashing')])

    sim = TurnsSimResult(turns=[turn1, turn2, turn3])

    result = max_single_turn_damage_by_source(sim)

    assert result[s] == 9


def test_total_damage_by_type():
    s1 = SourceRef(kind=SourceKind.WEAPON, name='Sword')
    s2 = SourceRef(kind=SourceKind.CLASS_FEATURE, name='Smite')

    turn = TurnResult(
        attacks=[
            _make_attack(s1, 6, 'slashing'),
            _make_attack(s2, 8, 'radiant'),
            _make_attack(s1, 3, 'slashing'),
        ]
    )

    sim = TurnsSimResult(turns=[turn])

    result = total_damage_by_type(sim)

    assert result['slashing'] == 9
    assert result['radiant'] == 8


def test_empty_simulation_returns_empty_dicts():
    sim = TurnsSimResult(turns=[])

    assert total_damage_by_source(sim) == {}
    assert max_single_turn_damage_by_source(sim) == {}
    assert total_damage_by_type(sim) == {}
