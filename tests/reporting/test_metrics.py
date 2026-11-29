from dataclasses import asdict

import pytest

from bg3sim.domain.sources import SourceKind
from bg3sim.domain.turns import TurnResult
from bg3sim.domain.types import HitOutcome
from bg3sim.engine.simulation import TurnsSimResult
from bg3sim.reporting.aggregate import mean_damage_by_source
from bg3sim.reporting.exceptions import ReportingValidationError
from bg3sim.reporting.metrics import TurnSimulationMetrics, TurnStats
from tests.support import attack_result, source

HIT_6 = attack_result(6, outcome=HitOutcome.HIT)
MISS_NAT3 = attack_result(outcome=HitOutcome.MISS, natural_roll=3)
CRIT_10 = attack_result(10, outcome=HitOutcome.CRIT, natural_roll=20)
MISS_NAT1 = attack_result(outcome=HitOutcome.MISS, natural_roll=1)


def _metrics(*turns: TurnResult) -> TurnSimulationMetrics:
    return TurnSimulationMetrics.from_result(TurnsSimResult(turns=turns))


def test_metrics_of_a_small_run() -> None:
    # Two turns dealing 6 and 10 over four attacks: hit, miss, crit, nat-1 miss.
    metrics = _metrics(
        TurnResult(attacks=[HIT_6, MISS_NAT3]), TurnResult(attacks=[CRIT_10, MISS_NAT1])
    )

    assert asdict(metrics) == pytest.approx(
        {
            'total_damage': 16,
            'max_damage': 10,
            'mean_damage': 8.0,
            'stddev_damage': 2.8284271247461903,
            'median_damage': 8.0,
            'p90_damage': 9.6,
            'p95_damage': 9.8,
            'zero_damage_rate': 0.0,
            'hit_rate': 0.5,
            'crit_rate': 0.25,
            'miss_rate': 0.5,
            'nat1_rate': 0.25,
            # No saves were made.
            'failed_save_rate': None,
            'mean_damage_per_save': None,
        }
    )


def test_damage_statistics_are_floats_even_for_integer_results() -> None:
    metrics = _metrics(TurnResult(attacks=[HIT_6]), TurnResult(attacks=[CRIT_10]))

    assert isinstance(metrics.mean_damage, float)
    assert isinstance(metrics.median_damage, float)


def test_stddev_is_zero_for_a_single_turn() -> None:
    assert _metrics(TurnResult(attacks=[HIT_6])).stddev_damage == 0.0


def test_zero_damage_rate_is_per_turn_and_counts_turns_without_attacks() -> None:
    metrics = _metrics(
        TurnResult(attacks=[HIT_6]), TurnResult(attacks=[MISS_NAT1]), TurnResult()
    )

    assert metrics.zero_damage_rate == pytest.approx(2 / 3)
    assert metrics.miss_rate == 0.5  # rates are per attack: one hit, one miss


def test_metrics_require_at_least_one_attack_roll_or_save() -> None:
    with pytest.raises(
        ReportingValidationError,
        match='TurnSimulationMetrics requires at least one attack roll or saving '
        'throw across all turns',
    ):
        _metrics(TurnResult(), TurnResult())


def test_summary_is_an_aligned_table() -> None:
    lines = _metrics(
        TurnResult(attacks=[attack_result(3), MISS_NAT3])
    ).summary.splitlines()

    assert len(lines) == 13
    assert len({line.index(':') for line in lines}) == 1  # labels left-aligned
    assert len({len(line) for line in lines}) == 1  # values right-aligned
    assert lines[0].startswith('DPR/DPT (Mean damage)')
    assert lines[0].endswith('3.00')
    assert lines[5].endswith(' 3')  # max damage is an integer
    assert lines[7].startswith('Hit rate')
    assert lines[7].endswith('50.00%')


def test_turn_stats_added_one_at_a_time_match_the_whole_run() -> None:
    turns = [
        TurnResult(attacks=[HIT_6, MISS_NAT3]),
        TurnResult(attacks=[CRIT_10, MISS_NAT1]),
        TurnResult(),
    ]
    stats = TurnStats()
    for turn in turns:
        stats.add(turn)

    assert stats.metrics() == _metrics(*turns)
    assert stats.mean_damage_by_source() == mean_damage_by_source(
        TurnsSimResult(turns=turns)
    )


def test_turn_stats_merge_equal_sources_in_first_seen_order() -> None:
    # Equal sources can be different objects, e.g. one per weapon in a plan.
    sword, smite = source('Sword', SourceKind.WEAPON), source('Smite')
    sword_again = source('Sword', SourceKind.WEAPON)
    assert sword == sword_again and sword is not sword_again
    stats = TurnStats.of(
        [
            TurnResult(attacks=[attack_result(3, damage_source=smite)]),
            TurnResult(
                attacks=[
                    attack_result(4, damage_source=sword),
                    attack_result(6, damage_source=sword_again),
                ]
            ),
        ]
    )

    by_source = stats.mean_damage_by_source()

    assert by_source == {smite: 1.5, sword: 5.0}
    assert list(by_source) == [smite, sword]


def test_turn_stats_without_attacks_have_no_metrics() -> None:
    with pytest.raises(ReportingValidationError, match='at least one attack'):
        TurnStats().metrics()
