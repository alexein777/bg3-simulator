"""
Measure what one click on Run costs a running API (roadmap L2).

A click sends a run (/turns) and then the damage-vs-AC chart (/sweep/ac), the
way the app does. This times both for the example requests the frontend tests
share (frontend/src/features/build/fixtures), at the app's three precisions,
clicking each one twice: the second click shows what repeating a seeded run
costs.

Usage: python scripts/measure_click.py [BASE_URL]  (default http://localhost:8000)

Run the API with ``BG3SIM_RATE_PER_MINUTE=0``, or the rate limit stops the
measurement. Standard library only, so it runs anywhere Python does.
"""

import json
import sys
import time
import urllib.request
from pathlib import Path
from typing import Any

FIXTURES = Path(__file__).resolve().parents[1] / 'frontend/src/features/build/fixtures'
EXAMPLES = {
    'Thief Rogue 4 (3 attacks, Sneak Attack)': 'thief-rogue-4.request.json',
    'Agonising Warlock 5 (2 beams)': 'agonising-warlock-5.request.json',
    'Warlock 5 + Fireball (beams and a save)': 'warlock-fireball.request.json',
}
PRECISIONS = {'Quick': 1_000, 'Standard': 10_000, 'Precise': 100_000}
# As the app's chart: even ACs 10-36 plus the target, at up to 10,000 turns
# each (acChart.ts, decision D9). The target AC is the run itself.
CHART_ACS = range(10, 37, 2)
MAX_CHART_TURNS = 10_000


def post(base_url: str, path: str, body: dict[str, Any]) -> float:
    """POST ``body`` and return the seconds until the whole response arrived."""
    request = urllib.request.Request(
        f'{base_url}{path}',
        data=json.dumps(body).encode(),
        headers={'Content-Type': 'application/json'},
        method='POST',
    )
    start = time.perf_counter()
    with urllib.request.urlopen(request, timeout=600) as response:
        response.read()
    return time.perf_counter() - start


def click(base_url: str, run: dict[str, Any]) -> tuple[float, float]:
    """One click: the run, then its chart. Returns both times in seconds."""
    target = run['target_ac']
    sweep = {
        'iterations': min(run['iterations'], MAX_CHART_TURNS),
        'seed': run['seed'],
        'ac_values': [ac for ac in sorted({*CHART_ACS, target}) if ac != target],
        'plan': run['plan'],
        'budget_spec': run['budget_spec'],
        'target_defenses': run['target_defenses'],
        'target_saves': run['target_saves'],
    }
    return (
        post(base_url, '/api/v1/simulations/turns', run),
        post(base_url, '/api/v1/simulations/sweep/ac', sweep),
    )


def main() -> None:
    base_url = (sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8000').rstrip(
        '/'
    )
    print(f'Measuring {base_url}\n')
    print('| Example | Precision | Run | Chart | Click | Same click again |')
    print('|---|---|---|---|---|---|')
    for name, fixture in EXAMPLES.items():
        request = json.loads((FIXTURES / fixture).read_text())
        for label, turns in PRECISIONS.items():
            run = {**request, 'iterations': turns}
            first = click(base_url, run)
            again = click(base_url, run)
            print(
                f'| {name} | {label} | {first[0]:.2f} s | {first[1]:.2f} s '
                f'| {sum(first):.2f} s | {sum(again):.2f} s |'
            )


if __name__ == '__main__':
    main()
