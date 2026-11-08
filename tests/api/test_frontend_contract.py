"""
The UI's Thief Rogue example, posted to the real API.

The fixture is shared with ``frontend/src/features/build/compile.test.ts``,
which checks that the UI compiles the example to exactly this request. Together
they pin the contract between the frontend's build compiler and the backend.
"""

import json
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

from bg3sim.api.app import create_app

FIXTURE = (
    Path(__file__).resolve().parents[2]
    / 'frontend/src/features/build/fixtures/thief-rogue-4.request.json'
)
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


def test_rogue_example_sweep_matches_the_single_ac_run_at_its_ac() -> None:
    # The damage-vs-AC chart sends the same plan with ac_values instead of
    # target_ac. Each AC has its own RNG(seed), so AC 16 repeats the run above.
    request = _request()
    del request['target_ac']
    request['ac_values'] = [36, 16]

    response = TestClient(create_app()).post(SWEEP_URL, json=request)

    assert response.status_code == 200, response.text
    rows = {row['ac']: row['metrics'] for row in response.json()['rows']}
    assert rows[16]['total_damage'] == EXPECTED_SNEAK_ATTACK_TOTAL
    assert rows[36]['hit_rate'] < rows[16]['hit_rate']
