"""The cache of answers to seeded requests (api/result_cache.py, roadmap L2)."""

import threading
from typing import Any

import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel

from bg3sim.api.app import create_app
from bg3sim.api.dependencies import get_simulation_service
from bg3sim.api.result_cache import ResultCache, cache_key, serve
from bg3sim.api.settings import ServerSettings
from bg3sim.api.throttle import ConcurrencyGate, ServerBusyError
from bg3sim.application.services.simulation_service import SimulationService

TURNS_URL = '/api/v1/simulations/turns'
SWEEP_URL = '/api/v1/simulations/sweep/ac'
RUN = {'target_ac': 16, 'iterations': 50, 'seed': 7}
SWEEP = {'ac_values': [12, 16], 'iterations': 50, 'seed': 7}


class Body(BaseModel):
    seed: int | None
    turns: int = 10


# --- ResultCache -----------------------------------------------------------------


def test_the_least_recently_used_answer_is_dropped_first() -> None:
    cache = ResultCache[str](max_entries=2)
    cache.put('a', 'A')
    cache.put('b', 'B')
    assert cache.get('a') == 'A'  # now 'b' is the oldest

    cache.put('c', 'C')

    assert (cache.get('a'), cache.get('b'), cache.get('c')) == ('A', None, 'C')
    assert len(cache) == 2
    assert (cache.hits, cache.misses) == (3, 1)


def test_putting_a_key_again_refreshes_it() -> None:
    cache = ResultCache[str](max_entries=2)
    cache.put('a', 'A')
    cache.put('b', 'B')
    cache.put('a', 'A2')
    cache.put('c', 'C')

    assert (cache.get('a'), cache.get('b')) == ('A2', None)


def test_zero_entries_keeps_nothing() -> None:
    cache = ResultCache[str](max_entries=0)
    cache.put('a', 'A')

    assert cache.get('a') is None
    assert len(cache) == 0


# --- Keys ------------------------------------------------------------------------


def test_equal_seeded_requests_share_a_key_and_anything_else_differs() -> None:
    key = cache_key('turns', Body(seed=1))

    assert key == cache_key('turns', Body(seed=1))
    assert key != cache_key('sweep/ac', Body(seed=1))
    assert key != cache_key('turns', Body(seed=2))
    assert key != cache_key('turns', Body(seed=1, turns=11))


def test_an_unseeded_request_has_no_key() -> None:
    assert cache_key('turns', Body(seed=None)) is None


# --- serve -----------------------------------------------------------------------


def test_serve_simulates_once_per_key_and_never_for_no_key() -> None:
    cache = ResultCache[int](max_entries=8)
    gate = ConcurrencyGate(slots=1, wait_seconds=0)
    calls: list[int] = []

    def simulate() -> int:
        calls.append(1)
        return len(calls)

    assert serve(cache, 'k', gate, simulate) == 1
    assert serve(cache, 'k', gate, simulate) == 1
    assert serve(cache, None, gate, simulate) == 2
    assert serve(cache, None, gate, simulate) == 3
    assert len(calls) == 3


def test_a_cached_answer_doesnt_wait_for_a_busy_server() -> None:
    cache = ResultCache[str](max_entries=8)
    gate = ConcurrencyGate(slots=1, wait_seconds=0)
    cache.put('k', 'cached')

    with gate.slot():
        assert serve(cache, 'k', gate, lambda: 'fresh') == 'cached'
        with pytest.raises(ServerBusyError):
            serve(cache, 'other', gate, lambda: 'fresh')


def test_a_failure_isnt_cached() -> None:
    cache = ResultCache[str](max_entries=8)
    gate = ConcurrencyGate(slots=1, wait_seconds=0)

    def fail() -> str:
        raise RuntimeError('simulation failed')

    with pytest.raises(RuntimeError):
        serve(cache, 'k', gate, fail)

    assert serve(cache, 'k', gate, lambda: 'worked') == 'worked'


# --- Over HTTP -------------------------------------------------------------------


class CountingService(SimulationService):
    """The real service, counting the simulations it runs."""

    def __init__(self) -> None:
        super().__init__()
        self.runs = 0
        self._lock = threading.Lock()

    def simulate_turns(self, request: Any) -> Any:
        with self._lock:
            self.runs += 1
        return super().simulate_turns(request)

    def sweep_ac(self, request: Any) -> Any:
        with self._lock:
            self.runs += 1
        return super().sweep_ac(request)


def _counted(**settings: Any) -> tuple[TestClient, CountingService]:
    app = create_app(sweep_workers=1, settings=ServerSettings(**settings))
    service = CountingService()
    app.dependency_overrides[get_simulation_service] = lambda: service
    return TestClient(app), service


def test_a_repeated_seeded_request_is_answered_without_simulating() -> None:
    client, service = _counted()

    first = client.post(TURNS_URL, json=RUN)
    again = client.post(TURNS_URL, json=RUN)
    chart = client.post(SWEEP_URL, json=SWEEP)
    chart_again = client.post(SWEEP_URL, json=SWEEP)

    assert first.status_code == again.status_code == 200
    assert again.content == first.content
    assert chart_again.content == chart.content
    assert service.runs == 2


def test_unseeded_and_different_requests_are_simulated_each_time() -> None:
    client, service = _counted()

    client.post(TURNS_URL, json={**RUN, 'seed': None})
    client.post(TURNS_URL, json={**RUN, 'seed': None})
    client.post(TURNS_URL, json=RUN)
    client.post(TURNS_URL, json={**RUN, 'target_ac': 17})

    assert service.runs == 4


def test_the_cache_can_be_turned_off() -> None:
    client, service = _counted(cache_entries=0)

    client.post(TURNS_URL, json=RUN)
    client.post(TURNS_URL, json=RUN)

    assert service.runs == 2


def test_cached_answers_are_byte_identical_to_fresh_ones() -> None:
    cached = TestClient(create_app(sweep_workers=1))
    fresh = TestClient(
        create_app(sweep_workers=1, settings=ServerSettings(cache_entries=0))
    )

    for url, body in ((TURNS_URL, RUN), (SWEEP_URL, SWEEP)):
        cached.post(url, json=body)
        assert cached.post(url, json=body).content == fresh.post(url, json=body).content


def test_a_cached_answer_still_counts_against_the_rate_limit() -> None:
    client, service = _counted(rate_per_minute=2)

    assert client.post(TURNS_URL, json=RUN).status_code == 200
    assert client.post(TURNS_URL, json=RUN).status_code == 200
    assert client.post(TURNS_URL, json=RUN).status_code == 429
    assert service.runs == 1


def test_a_cached_answer_is_served_while_the_server_is_busy() -> None:
    app = create_app(
        sweep_workers=1, settings=ServerSettings(max_concurrent=1, queue_seconds=0)
    )
    client = TestClient(app)
    client.post(TURNS_URL, json=RUN)

    with app.state.gate.slot():
        assert client.post(TURNS_URL, json=RUN).status_code == 200
        assert client.post(TURNS_URL, json={**RUN, 'seed': 8}).status_code == 503
