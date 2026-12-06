"""
Write the Welcome page's example results (roadmap L4a) and the Guide's worked
example (L4b).

Usage:
    uv run --locked --extra dev python scripts/showcase.py

Each example build's request fixture is the request the simulator sends for
that preset with the default target (frontend/src/features/build/
compile.test.ts checks that). This posts each one to the real API in-process,
as the app would, and writes the run's average and its damage-vs-AC chart to
frontend/src/site/showcase.json. The Guide's example is the Thief Rogue
against a goblin warrior; its whole response is stored, so the Guide can
quote any statistic.

Rerun it whenever seeded results change. tests/api/test_showcase.py fails
until the stored numbers match the engine again.
"""

import json
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

from bg3sim.api.app import create_app
from bg3sim.api.settings import ServerSettings

ROOT = Path(__file__).resolve().parents[1]
FIXTURES = ROOT / 'frontend/src/features/build/fixtures'
OUTPUT = ROOT / 'frontend/src/site/showcase.json'
# Preset ids (frontend/src/features/build/presets.ts), in slide order. Each
# has a fixture named <id>.request.json.
EXAMPLES = ('thief-rogue-4', 'champion-fighter-4', 'agonising-warlock-5')
# As the app's chart (acChart.ts): even ACs 10-36 plus the target, at up to
# 10,000 turns per AC (decision D9).
CHART_ACS = range(10, 37, 2)
MAX_CHART_TURNS = 10_000
# The Guide's example: a Goblin Camp goblin warrior, AC 13 on Balanced
# (bg3.wiki: Nrog, Trinzas, Plig and Druk in the Shattered Sanctum).
GUIDE_EXAMPLE = 'thief-rogue-4'
GUIDE_TARGET_AC = 13


def fixture(example_id: str) -> dict[str, Any]:
    request: dict[str, Any] = json.loads(
        (FIXTURES / f'{example_id}.request.json').read_text()
    )
    return request


def post(client: TestClient, path: str, body: dict[str, Any]) -> dict[str, Any]:
    response = client.post(f'/api/v1/simulations/{path}', json=body)
    response.raise_for_status()
    result: dict[str, Any] = response.json()
    return result


def showcase(client: TestClient, example_id: str) -> dict[str, Any]:
    run = fixture(example_id)
    target = run['target_ac']
    mean = post(client, 'turns', run)['metrics']['mean_damage']
    sweep = post(
        client,
        'sweep/ac',
        {
            'iterations': min(run['iterations'], MAX_CHART_TURNS),
            'seed': run['seed'],
            'ac_values': [ac for ac in CHART_ACS if ac != target],
            'plan': run['plan'],
            'budget_spec': run['budget_spec'],
            'target_defenses': run['target_defenses'],
            'target_saves': run['target_saves'],
        },
    )
    chart = [
        {'ac': row['ac'], 'mean_damage': row['metrics']['mean_damage']}
        for row in sweep['rows']
    ]
    chart.append({'ac': target, 'mean_damage': mean})
    return {
        'id': example_id,
        'target_ac': target,
        'iterations': run['iterations'],
        'seed': run['seed'],
        'mean_damage': mean,
        'chart': sorted(chart, key=lambda point: point['ac']),
    }


def guide_example(client: TestClient) -> dict[str, Any]:
    run = {**fixture(GUIDE_EXAMPLE), 'target_ac': GUIDE_TARGET_AC}
    return {
        'id': GUIDE_EXAMPLE,
        'target_ac': GUIDE_TARGET_AC,
        'response': post(client, 'turns', run),
    }


def main() -> None:
    app = create_app(sweep_workers=2, settings=ServerSettings(rate_per_minute=0))
    with TestClient(app) as client:
        examples = [showcase(client, example_id) for example_id in EXAMPLES]
        guide = guide_example(client)
    OUTPUT.write_text(
        json.dumps(
            {
                'generated_by': 'scripts/showcase.py',
                'examples': examples,
                'guide': guide,
            },
            indent=4,
        )
        + '\n'
    )
    for example in examples:
        mean, ac = example['mean_damage'], example['target_ac']
        print(f'{example["id"]}: {mean:.2f} at AC {ac}')
    guide_mean = guide['response']['metrics']['mean_damage']
    print(f'guide, {GUIDE_EXAMPLE}: {guide_mean:.2f} at AC {GUIDE_TARGET_AC}')


if __name__ == '__main__':
    main()
