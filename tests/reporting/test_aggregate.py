import pytest

from bg3sim.domain.attacks import AttackBonusRollResult, AttackResult, AttackRollResult
from bg3sim.domain.damages import DamageContribution, DamageResult
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.turns import TurnResult
from bg3sim.domain.types import DamageType, HitOutcome
from bg3sim.engine.simulation import TurnsSimResult
from bg3sim.reporting.aggregate import (
    max_single_turn_damage_by_source,
    total_damage_by_source,
    total_damage_by_type,
)


def _make_attack(
    source: SourceRef, amount: int, damage_type: DamageType
) -> AttackResult:
    contrib = DamageContribution(source=source, damage_type=damage_type, amount=amount)
    dmg = DamageResult(total=amount, contributions=[contrib])
    attack_roll_result = AttackRollResult(
        natural_roll=15,
        bonus_result=AttackBonusRollResult(total=5, contributions=[]),
        hit_outcome=HitOutcome.HIT,
    )
    return AttackResult(attack_roll_result=attack_roll_result, damage_result=dmg)


def test_total_damage_by_source_sums_across_turns():
    s1 = SourceRef(kind=SourceKind.WEAPON, name='Sword')
    s2 = SourceRef(kind=SourceKind.CLASS_FEATURE, name='Smite')

    turn1 = TurnResult(
        attacks=[
            _make_attack(s1, 5, DamageType.SLASHING),
            _make_attack(s2, 8, DamageType.RADIANT),
        ]
    )
    turn2 = TurnResult(
        attacks=[
            _make_attack(s1, 7, DamageType.SLASHING),
        ]
    )

    sim = TurnsSimResult(turns=[turn1, turn2])

    result = total_damage_by_source(sim)

    assert result[s1] == 12  # 5 + 7
    assert result[s2] == 8


def test_max_single_turn_damage_by_source():
    s = SourceRef(kind=SourceKind.WEAPON, name='Sword')

    turn1 = TurnResult(attacks=[_make_attack(s, 5, DamageType.SLASHING)])
    turn2 = TurnResult(attacks=[_make_attack(s, 9, DamageType.SLASHING)])
    turn3 = TurnResult(attacks=[_make_attack(s, 4, DamageType.SLASHING)])

    sim = TurnsSimResult(turns=[turn1, turn2, turn3])

    result = max_single_turn_damage_by_source(sim)

    assert result[s] == 9


def test_total_damage_by_type():
    s1 = SourceRef(kind=SourceKind.WEAPON, name='Sword')
    s2 = SourceRef(kind=SourceKind.CLASS_FEATURE, name='Smite')

    turn = TurnResult(
        attacks=[
            _make_attack(s1, 6, DamageType.SLASHING),
            _make_attack(s2, 8, DamageType.RADIANT),
            _make_attack(s1, 3, DamageType.SLASHING),
        ]
    )

    sim = TurnsSimResult(turns=[turn])

    result = total_damage_by_type(sim)

    assert result[DamageType.SLASHING] == 9
    assert result[DamageType.RADIANT] == 8


def test_empty_simulation_returns_empty_dicts():
    sim = TurnsSimResult(turns=[])

    assert total_damage_by_source(sim) == {}
    assert max_single_turn_damage_by_source(sim) == {}
    assert total_damage_by_type(sim) == {}
