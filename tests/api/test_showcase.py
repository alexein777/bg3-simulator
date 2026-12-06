"""
The Welcome page's example results and the Guide's example
(frontend/src/site/showcase.json, L4a and L4b) still match the engine.

scripts/showcase.py writes them by posting each example's request fixture to
the API. These tests rerun the runs, so a change to seeded results fails here
until the script is rerun. The fixtures equal what the simulator sends for
each preset (frontend compile.test.ts), so "Try this build" reproduces them.
"""

import json
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from bg3sim.api.app import create_app

ROOT = Path(__file__).resolve().parents[2]
SHOWCASE = json.loads((ROOT / 'frontend/src/site/showcase.json').read_text())
FIXTURES = ROOT / 'frontend/src/features/build/fixtures'
EXAMPLES = SHOWCASE['examples']
CHART_ACS = set(range(10, 37, 2))


def _fixture(example: dict[str, Any]) -> dict[str, Any]:
    request: dict[str, Any] = json.loads(
        (FIXTURES / f'{example["id"]}.request.json').read_text()
    )
    return request


def _mean_at(request: dict[str, Any], ac: int, iterations: int) -> float:
    response = TestClient(create_app()).post(
        '/api/v1/simulations/turns',
        json={**request, 'target_ac': ac, 'iterations': iterations},
    )
    assert response.status_code == 200, response.text
    mean: float = response.json()['metrics']['mean_damage']
    return mean


def test_there_is_a_slide_for_each_example_build() -> None:
    assert [example['id'] for example in EXAMPLES] == [
        'thief-rogue-4',
        'champion-fighter-4',
        'agonising-warlock-5',
    ]


@pytest.mark.parametrize('example', EXAMPLES, ids=lambda example: example['id'])
def test_the_stored_average_is_the_engines(example: dict[str, Any]) -> None:
    request = _fixture(example)
    stored = (example['target_ac'], example['iterations'], example['seed'])
    assert stored == (request['target_ac'], request['iterations'], request['seed'])

    mean = _mean_at(request, request['target_ac'], request['iterations'])

    assert example['mean_damage'] == mean


@pytest.mark.parametrize('example', EXAMPLES, ids=lambda example: example['id'])
def test_the_chart_is_the_apps_chart(example: dict[str, Any]) -> None:
    """The chart's ACs, its target point, and its ends, each rerun."""
    request = _fixture(example)
    points = {point['ac']: point['mean_damage'] for point in example['chart']}

    assert set(points) == CHART_ACS | {example['target_ac']}
    assert points[example['target_ac']] == example['mean_damage']
    # Each AC has its own RNG from the seed (D4), so a run at one AC equals
    # that AC's chart point.
    chart_turns = min(request['iterations'], 10_000)
    for ac in (min(points), max(points)):
        assert points[ac] == _mean_at(request, ac, chart_turns)


def test_the_guides_example_is_the_engines_whole_answer() -> None:
    """The Guide quotes this run's statistics: the Rogue against AC 13."""
    guide = SHOWCASE['guide']
    request = {**_fixture(guide), 'target_ac': guide['target_ac']}

    response = TestClient(create_app()).post('/api/v1/simulations/turns', json=request)

    assert (guide['id'], guide['target_ac']) == ('thief-rogue-4', 13)
    assert response.json() == guide['response']
