"""
Check that a running site works end to end (roadmap L3).

Usage:
    python scripts/smoke_test.py [BASE_URL] [--api-only]

BASE_URL defaults to http://localhost (the compose site). ``--api-only`` skips
the page and proxy checks, for a bare API such as ``uvicorn`` on port 8000.

The run check posts the Thief Rogue example the frontend tests share, and
expects its pinned seeded total: the same number tests/api/test_frontend_
contract.py pins. A wrong build, a stale image or a broken proxy fails it.
Standard library only, so it runs on any server with Python.
"""

import json
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
ROGUE = ROOT / 'frontend/src/features/build/fixtures/thief-rogue-4.request.json'
# Seed 42, 10,000 turns at AC 16 (EXPECTED_SNEAK_ATTACK_TOTAL in the contract test).
ROGUE_TOTAL = 162_088
SECURITY_HEADERS = ('X-Content-Type-Options', 'Content-Security-Policy')


class SmokeTestFailure(Exception):
    pass


def fetch(
    url: str, body: dict[str, Any] | None = None
) -> tuple[int, dict[str, str], bytes]:
    request = urllib.request.Request(
        url,
        data=None if body is None else json.dumps(body).encode(),
        headers={'Content-Type': 'application/json'} if body is not None else {},
        method='GET' if body is None else 'POST',
    )
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            return response.status, dict(response.headers), response.read()
    except urllib.error.HTTPError as error:
        return error.code, dict(error.headers), error.read()


def check(condition: bool, message: str) -> None:
    if not condition:
        raise SmokeTestFailure(message)
    print(f'  ok  {message}')


def wait_for_health(base: str, seconds: float = 60) -> None:
    deadline = time.monotonic() + seconds
    while True:
        try:
            status, _, body = fetch(f'{base}/health')
            if status == 200 and json.loads(body) == {'status': 'ok'}:
                print('  ok  /health answers {"status": "ok"}')
                return
        except (OSError, ValueError):
            pass
        if time.monotonic() > deadline:
            raise SmokeTestFailure(f'/health did not answer within {seconds:.0f} s')
        time.sleep(1)


def check_api(base: str) -> None:
    run = json.loads(ROGUE.read_text())
    status, _, body = fetch(f'{base}/api/v1/simulations/turns', run)
    check(status == 200, f'a run answers 200 (got {status})')
    total = json.loads(body)['metrics']['total_damage']
    check(
        total == ROGUE_TOTAL,
        f'the Rogue example totals {ROGUE_TOTAL:,} (got {total:,})',
    )

    acs = [ac for ac in range(10, 37, 2) if ac != run['target_ac']]
    sweep = {
        'iterations': run['iterations'],
        'seed': run['seed'],
        'ac_values': acs,
        'plan': run['plan'],
        'budget_spec': run['budget_spec'],
        'target_defenses': run['target_defenses'],
        'target_saves': run['target_saves'],
    }
    status, _, body = fetch(f'{base}/api/v1/simulations/sweep/ac', sweep)
    check(status == 200, f'a chart answers 200 (got {status})')
    rows = [row['ac'] for row in json.loads(body)['rows']]
    check(rows == acs, f'the chart has a row for each of its {len(acs)} ACs')


def check_site(base: str) -> None:
    status, headers, body = fetch(f'{base}/')
    page = body.decode(errors='replace')
    check(status == 200 and '<div id="root">' in page, 'the app page is served')
    for name in SECURITY_HEADERS:
        check(name in headers, f'the page sends {name}')
    check(
        headers.get('Cache-Control') == 'no-cache', 'the page is revalidated (no-cache)'
    )
    check(
        '<meta name="description"' in page and '<meta property="og:title"' in page,
        'the page has a description and link-preview tags',
    )
    # Not the app page: a missing file would fall back to it with a 200.
    for name in ('favicon.ico', 'favicon.svg', 'apple-touch-icon.png', 'social.png'):
        status, headers, _ = fetch(f'{base}/{name}')
        check(
            status == 200 and headers.get('Content-Type', '').startswith('image/'),
            f'/{name} is served as an image',
        )

    asset = re.search(r'src="(/assets/[^"]+\.js)"', page)
    check(asset is not None, 'the page loads a hashed script')
    assert asset is not None
    status, headers, _ = fetch(f'{base}{asset.group(1)}')
    check(status == 200, f'{asset.group(1)} is served')
    check(
        'immutable' in headers.get('Cache-Control', ''),
        'hashed assets are cached as immutable',
    )

    status, _, body = fetch(f'{base}/some/app/path')
    check(
        status == 200 and b'<div id="root">' in body,
        'unknown paths fall back to the app',
    )


def main(argv: list[str]) -> int:
    args = [arg for arg in argv if not arg.startswith('--')]
    base = (args[0] if args else 'http://localhost').rstrip('/')
    print(f'Smoke-testing {base}')
    try:
        wait_for_health(base)
        check_api(base)
        if '--api-only' not in argv:
            check_site(base)
    except SmokeTestFailure as failure:
        print(f'FAIL {failure}')
        return 1
    print('All checks passed.')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
