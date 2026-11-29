"""
The UI's examples (Thief Rogue, Agonising Warlock), posted to the real API.

The fixtures are shared with ``frontend/src/features/build/compile.test.ts``,
which checks that the UI compiles each example to exactly that request.
Together they pin the contract between the frontend's build compiler and the
backend.
"""

import json
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from bg3sim.api.app import create_app

FIXTURES = Path(__file__).resolve().parents[2] / 'frontend/src/features/build/fixtures'
FIXTURE = FIXTURES / 'thief-rogue-4.request.json'
WARLOCK_FIXTURE = FIXTURES / 'agonising-warlock-5.request.json'
FIREBALL_FIXTURE = FIXTURES / 'warlock-fireball.request.json'
TURNS_URL = '/api/v1/simulations/turns'
SWEEP_URL = '/api/v1/simulations/sweep/ac'

# Seed 42, 10,000 turns at AC 16. Without Sneak Attack, this is the old
# hand-built quickstart plan (1d4 + 5 main hand, 2x 1d4 + 1 off hand, +7 to hit),
# so it rolls the same dice and gives the same total.
QUICKSTART_TOTAL = 90_682
# 16.21 per turn. Analytic check: 9.07 + P(any hit) 0.936 x E[2d6 on the first
# hit, doubled on a 1-in-12 crit] 7.58 = 16.17.
EXPECTED_SNEAK_ATTACK_TOTAL = 162_088


def _request() -> dict[str, Any]:
    request: dict[str, Any] = json.loads(FIXTURE.read_text())
    return request


def _simulate(request: dict[str, Any]) -> dict[str, Any]:
    response = TestClient(create_app()).post(TURNS_URL, json=request)
    assert response.status_code == 200, response.text
    body: dict[str, Any] = response.json()
    return body


def test_rogue_example_without_sneak_attack_matches_the_hand_built_quickstart() -> None:
    request = _request()
    for step in request['plan']['steps']:
        step['attack']['once_per_turn_damage'] = []

    body = _simulate(request)

    assert body['metrics']['total_damage'] == QUICKSTART_TOTAL


def test_rogue_example_reports_sneak_attack_in_the_breakdown() -> None:
    body = _simulate(_request())

    assert body['metrics']['total_damage'] == EXPECTED_SNEAK_ATTACK_TOTAL
    assert {row['name'] for row in body['damage_by_source']} == {
        'Dagger (main hand)',
        'Dagger (off hand)',
        'Dexterity',
        'Weapon enchantment',
        'Sneak Attack',
    }


# The same seeded run against a target that resists piercing, the Rogue's only
# damage type. Each attack's own damage and its Sneak Attack are halved
# separately, rounding down: 74,137, a bit under half of 162,088.
EXPECTED_RESISTED_TOTAL = 74_137


@pytest.mark.parametrize(
    ('target_defenses', 'total'),
    [
        ({}, EXPECTED_SNEAK_ATTACK_TOTAL),
        ({'resistances': ['piercing']}, EXPECTED_RESISTED_TOTAL),
        ({'vulnerabilities': ['piercing']}, 2 * EXPECTED_SNEAK_ATTACK_TOTAL),
        ({'immunities': ['piercing']}, 0),
        # BG3: resistance and vulnerability to one type cancel out.
        (
            {'resistances': ['piercing'], 'vulnerabilities': ['piercing']},
            EXPECTED_SNEAK_ATTACK_TOTAL,
        ),
        ({'immunities': ['fire', 'slashing']}, EXPECTED_SNEAK_ATTACK_TOTAL),
    ],
)
def test_target_defenses_change_damage_but_not_the_dice(
    target_defenses: dict[str, list[str]], total: int
) -> None:
    plain = _simulate(_request())['metrics']

    body = _simulate({**_request(), 'target_defenses': target_defenses})

    metrics = body['metrics']
    assert metrics['total_damage'] == total
    for rate in ('hit_rate', 'crit_rate', 'miss_rate', 'nat1_rate'):
        assert metrics[rate] == plain[rate]
    # The breakdown still adds up to the average: each defense is a row.
    assert sum(row['mean_damage'] for row in body['damage_by_source']) == (
        pytest.approx(metrics['mean_damage'])
    )


def test_a_resisted_run_shows_what_resistance_took_in_the_breakdown() -> None:
    body = _simulate({**_request(), 'target_defenses': {'resistances': ['piercing']}})

    rows = {row['name']: row for row in body['damage_by_source']}
    assert rows['Resistance: piercing']['kind'] == 'condition'
    assert rows['Resistance: piercing']['mean_damage'] == pytest.approx(
        (EXPECTED_RESISTED_TOTAL - EXPECTED_SNEAK_ATTACK_TOTAL) / 10_000
    )
    assert body['damage_by_source'][-1]['name'] == 'Resistance: piercing'


def test_rogue_example_sweep_matches_the_single_ac_run_at_its_ac() -> None:
    # The damage-vs-AC chart sends the same plan with ac_values instead of
    # target_ac. Each AC has its own RNG(seed), so AC 16 repeats the run above.
    request = _request()
    del request['target_ac']
    request['ac_values'] = [36, 16]
    client = TestClient(create_app())

    response = client.post(SWEEP_URL, json=request)
    resisted = client.post(
        SWEEP_URL, json={**request, 'target_defenses': {'resistances': ['piercing']}}
    )

    assert response.status_code == 200, response.text
    rows = {row['ac']: row['metrics'] for row in response.json()['rows']}
    assert rows[16]['total_damage'] == EXPECTED_SNEAK_ATTACK_TOTAL
    assert rows[36]['hit_rate'] < rows[16]['hit_rate']
    assert resisted.status_code == 200, resisted.text
    resisted_rows = {row['ac']: row['metrics'] for row in resisted.json()['rows']}
    assert resisted_rows[16]['total_damage'] == EXPECTED_RESISTED_TOTAL


# Seed 42, 10,000 turns at AC 16: Eldritch Blast, two beams of 1d10 + 4 force,
# +7 to hit. Analytic check: each beam hits on 9-20 (60%), crits on 20 (5%),
# so 0.55 x 9.5 + 0.05 x 15 = 5.975 per beam, 11.95 per turn.
EXPECTED_WARLOCK_TOTAL = 118_723


def test_warlock_example_casts_two_beams_with_agonising_blast() -> None:
    request: dict[str, Any] = json.loads(WARLOCK_FIXTURE.read_text())

    body = _simulate(request)

    metrics = body['metrics']
    assert metrics['total_damage'] == EXPECTED_WARLOCK_TOTAL
    assert abs(metrics['mean_damage'] - 11.95) < 0.15  # within the 95% margin
    assert abs(metrics['hit_rate'] - 0.60) < 0.01
    assert {row['name'] for row in body['damage_by_source']} == {
        'Eldritch Blast',
        'Agonising Blast',
    }


# Seed 42, 10,000 turns: the Warlock example with Action Surge, then a custom
# saving-throw spell from the UI: 8d6 fire, a DEX save against DC 15 (8 +
# proficiency 3 + Charisma 4), half on a success, against DEX +2. Analytic
# check: Eldritch Blast 11.95 as above; the target fails on a natural 1-12
# (60%), and 8d6 averages 28, halved (rounding down) to 13.75, so the save
# deals 0.6 x 28 + 0.4 x 13.75 = 22.30. Together 34.25.
EXPECTED_FIREBALL_TOTAL = 343_295


def test_a_custom_save_spell_from_the_ui_runs_against_the_targets_save() -> None:
    request: dict[str, Any] = json.loads(FIREBALL_FIXTURE.read_text())
    assert request['plan']['steps'][1]['save']['dc'] == 15
    assert request['target_saves']['dexterity'] == 2

    body = _simulate(request)

    metrics = body['metrics']
    assert metrics['total_damage'] == EXPECTED_FIREBALL_TOTAL
    # Within the 95% margin: 1.96 x 11.2 / sqrt(10,000) = 0.22.
    assert abs(metrics['mean_damage'] - 34.25) < 0.22
    assert abs(metrics['failed_save_rate'] - 0.60) < 0.015
    assert abs(metrics['mean_damage_per_save'] - 22.30) < 0.2
    # The hit rate stays about the beams' attack rolls.
    assert abs(metrics['hit_rate'] - 0.60) < 0.01
    assert {(row['kind'], row['name']) for row in body['damage_by_source']} == {
        ('spell', 'Eldritch Blast'),
        ('class_feature', 'Agonising Blast'),
        ('spell', 'Fireball'),
        ('condition', 'Successful save: fire'),
    }
