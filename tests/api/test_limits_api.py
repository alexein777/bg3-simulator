"""
Request limits over HTTP (roadmap L1, L1b): caps are 422s, a body over its
size cap a 413, a full server a 503 and a busy client a 429, each with a
message for the player and, when it's worth retrying, a Retry-After header.
"""

import json
from concurrent.futures import Executor
from concurrent.futures.process import BrokenProcessPool
from ipaddress import ip_network
from pathlib import Path
from typing import Any

from fastapi import FastAPI
from fastapi.testclient import TestClient

from bg3sim.api.app import create_app
from bg3sim.api.mappers import to_turn_plan
from bg3sim.api.schemas.simulation import TurnPlanRequestSchema
from bg3sim.api.settings import ServerSettings
from bg3sim.application.limits import RequestLimits, TurnWork

TURNS_URL = '/api/v1/simulations/turns'
SWEEP_URL = '/api/v1/simulations/sweep/ac'
# The default plan: cheap to simulate.
RUN = {'target_ac': 16, 'iterations': 20, 'seed': 1}
SWEEP = {'ac_values': [12, 16], 'iterations': 20, 'seed': 1}
JSON_HEADERS = {'Content-Type': 'application/json'}
FIXTURES = Path(__file__).resolve().parents[2] / 'frontend/src/features/build/fixtures'


def _app(**settings: Any) -> FastAPI:
    return create_app(sweep_workers=1, settings=ServerSettings(**settings))


def _error(response: Any) -> tuple[str, str]:
    error = response.json()['error']
    return error['code'], error['message']


def test_requests_over_the_caps_are_422s_saying_what_the_limit_is() -> None:
    client = TestClient(
        _app(limits=RequestLimits(max_turns=20, max_sweep_turns=20, max_sweep_acs=2))
    )

    assert client.post(TURNS_URL, json=RUN).status_code == 200
    assert client.post(SWEEP_URL, json=SWEEP).status_code == 200
    too_long = client.post(TURNS_URL, json={**RUN, 'iterations': 21})
    too_wide = client.post(SWEEP_URL, json={**SWEEP, 'ac_values': [10, 12, 14]})

    assert too_long.status_code == 422
    assert _error(too_long) == (
        'use_case_validation_error',
        'A run can simulate at most 20 turns; this one asked for 21.',
    )
    assert too_wide.status_code == 422
    assert (
        _error(too_wide)[1] == 'A chart can cover at most 2 ACs; this one asked for 3.'
    )


def test_a_turn_over_the_cost_cap_is_a_422_on_both_routes() -> None:
    client = TestClient(_app(limits=RequestLimits(max_turn_cost=5)))

    for url, body in ((TURNS_URL, RUN), (SWEEP_URL, SWEEP)):
        response = client.post(url, json=body)

        assert response.status_code == 422
        code, message = _error(response)
        assert code == 'use_case_validation_error'
        assert message.startswith('This turn is too big to simulate: about ')
        assert message.endswith('Remove some attacks, bonuses or dice.')


def test_every_example_costs_a_small_part_of_the_default_cap() -> None:
    client = TestClient(_app())

    for fixture in sorted(FIXTURES.glob('*.request.json')):
        request = json.loads(fixture.read_text())
        plan = to_turn_plan(TurnPlanRequestSchema.model_validate(request['plan']))

        # 16-31 a turn, against a cap of 500.
        assert TurnWork.of(plan).cost < 50, fixture.name
        assert (
            client.post(TURNS_URL, json={**request, 'iterations': 20}).status_code
            == 200
        )


def test_a_body_over_the_size_cap_is_a_413_before_it_is_parsed() -> None:
    client = TestClient(_app(max_body_bytes=1024))
    # Padded with spaces, which JSON allows: the size is all that changes.
    at_cap = json.dumps(RUN).ljust(1024).encode()

    served = client.post(TURNS_URL, content=at_cap, headers=JSON_HEADERS)
    refused = client.post(TURNS_URL, content=at_cap + b' ', headers=JSON_HEADERS)

    assert served.status_code == 200
    assert refused.status_code == 413
    assert _error(refused) == (
        'request_too_large',
        'The request is too large: the most is 1 KB.',
    )


def test_a_client_over_its_rate_gets_a_429_with_retry_after() -> None:
    client = TestClient(_app(rate_per_minute=2))

    assert client.post(TURNS_URL, json=RUN).status_code == 200
    assert client.post(SWEEP_URL, json=SWEEP).status_code == 200
    limited = client.post(TURNS_URL, json=RUN)

    assert limited.status_code == 429
    assert _error(limited)[0] == 'rate_limited'
    assert (
        "You're running simulations faster than the server allows" in _error(limited)[1]
    )
    assert 1 <= int(limited.headers['Retry-After']) <= 60
    # Health checks aren't simulations, so they're never limited.
    assert client.get('/health').status_code == 200


def test_behind_a_trusted_proxy_each_player_has_their_own_limit() -> None:
    app = _app(rate_per_minute=1, trusted_proxies=(ip_network('172.18.0.0/16'),))
    client = TestClient(app, client=('172.18.0.2', 50_000))

    def run(player: str) -> int:
        response = client.post(TURNS_URL, json=RUN, headers={'X-Forwarded-For': player})
        return response.status_code

    assert run('198.51.100.1') == 200
    assert run('198.51.100.2') == 200
    assert run('198.51.100.1') == 429


def test_a_full_server_answers_503_busy_instead_of_queueing_forever() -> None:
    app = _app(max_concurrent=1, queue_seconds=0)
    client = TestClient(app)

    with app.state.gate.slot():
        busy = client.post(TURNS_URL, json=RUN)

    assert busy.status_code == 503
    assert busy.headers['Retry-After'] == '5'
    assert _error(busy) == (
        'server_busy',
        'The simulator is busy with other runs. Try again in a few seconds.',
    )
    assert client.post(TURNS_URL, json=RUN).status_code == 200


class _CrashingExecutor(Executor):
    def map(self, *args: Any, **kwargs: Any) -> Any:
        raise BrokenProcessPool('a worker process died')


def test_a_crashed_sweep_worker_is_a_503_worth_retrying() -> None:
    app = _app()
    app.state.sweep_executor = _CrashingExecutor()

    response = TestClient(app).post(SWEEP_URL, json=SWEEP)

    assert response.status_code == 503
    assert response.headers['Retry-After'] == '1'
    assert _error(response)[0] == 'service_unavailable'


def test_errors_without_a_retry_time_send_no_retry_after() -> None:
    response = TestClient(_app()).post(TURNS_URL, json={**RUN, 'iterations': 0})

    assert response.status_code == 422
    assert 'Retry-After' not in response.headers


def test_the_app_on_another_origin_can_read_retry_after() -> None:
    response = TestClient(_app(rate_per_minute=1)).post(
        TURNS_URL, json=RUN, headers={'Origin': 'http://localhost:5173'}
    )

    assert response.headers['access-control-expose-headers'] == 'Retry-After'


def test_settings_come_from_the_environment_by_default(monkeypatch: Any) -> None:
    monkeypatch.setenv('BG3SIM_RATE_PER_MINUTE', '1')
    client = TestClient(create_app(sweep_workers=1))

    assert client.post(TURNS_URL, json=RUN).status_code == 200
    assert client.post(TURNS_URL, json=RUN).status_code == 429
