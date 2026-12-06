"""The API's process pool for AC sweeps: configuration, lifespan, and wiring."""

from concurrent.futures.process import BrokenProcessPool

import pytest
from fastapi.testclient import TestClient

from bg3sim.api.app import create_app
from bg3sim.api.sweep_pool import SweepPool
from tests.support import InlineExecutor, exit_worker, square

SWEEP_URL = '/api/v1/simulations/sweep/ac'
SWEEP = {'iterations': 200, 'seed': 3, 'ac_values': [18, 12, 15]}


@pytest.fixture(autouse=True)
def _no_workers_setting(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv('BG3SIM_WORKERS', raising=False)


def _rows(client: TestClient) -> list[dict[str, object]]:
    response = client.post(SWEEP_URL, json=SWEEP)
    assert response.status_code == 200, response.text
    rows: list[dict[str, object]] = response.json()['rows']
    return rows


def test_sweeps_use_the_apps_executor() -> None:
    app = create_app(sweep_workers=1)
    executor = InlineExecutor()
    app.state.sweep_executor = executor

    _rows(TestClient(app))

    assert executor.submitted == 3


def test_a_running_app_sweeps_in_a_process_pool_with_the_same_results() -> None:
    serial = _rows(TestClient(create_app(sweep_workers=1)))

    app = create_app(sweep_workers=2)
    with TestClient(app) as client:
        pool = app.state.sweep_executor
        assert isinstance(pool, SweepPool)
        assert _rows(client) == serial

    assert app.state.sweep_executor is None
    with pytest.raises(RuntimeError, match='after shutdown'):
        pool.submit(print)


def test_one_worker_means_no_pool() -> None:
    app = create_app(sweep_workers=1)
    with TestClient(app):
        assert app.state.sweep_executor is None


def test_bg3sim_workers_sets_the_pool_size(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv('BG3SIM_WORKERS', ' 3 ')

    assert create_app().state.sweep_workers == 3
    assert create_app(sweep_workers=2).state.sweep_workers == 2


@pytest.mark.parametrize(('cpus', 'workers'), [(6, 6), (None, 1)])
def test_the_default_is_one_worker_per_cpu(
    monkeypatch: pytest.MonkeyPatch, cpus: int | None, workers: int
) -> None:
    monkeypatch.setattr('bg3sim.api.app.os.cpu_count', lambda: cpus)

    assert create_app().state.sweep_workers == workers


@pytest.mark.parametrize('setting', ['0', '-2', 'two', '1.5'])
def test_a_bad_bg3sim_workers_setting_fails_at_startup(
    monkeypatch: pytest.MonkeyPatch, setting: str
) -> None:
    monkeypatch.setenv('BG3SIM_WORKERS', setting)

    with pytest.raises(ValueError, match='BG3SIM_WORKERS must be a positive integer'):
        create_app()


# --- A pool that heals after a worker dies (roadmap L1, known issue #18) ---------


def test_the_pool_replaces_itself_when_a_worker_dies() -> None:
    pool = SweepPool(workers=2)
    try:
        assert list(pool.map(square, [2, 3])) == [4, 9]

        with pytest.raises(BrokenProcessPool):
            list(pool.map(exit_worker, [1]))

        assert pool.restarts == 1
        assert list(pool.map(square, [4, 5])) == [16, 25]
    finally:
        pool.shutdown()


def test_a_pool_that_broke_elsewhere_heals_on_the_next_submit() -> None:
    pool = SweepPool(workers=1)
    try:
        crash = pool.submit(exit_worker, 1)
        with pytest.raises(BrokenProcessPool):
            crash.result()

        # The broken pool refuses new work once; that refusal replaces it.
        with pytest.raises(BrokenProcessPool):
            pool.submit(square, 2)

        assert pool.restarts == 1
        assert pool.submit(square, 3).result() == 9
    finally:
        pool.shutdown()


def test_many_threads_seeing_one_crash_replace_the_pool_once() -> None:
    pool = SweepPool(workers=1)
    try:
        broken = pool._pool
        broken.shutdown()

        # Two requests both report the same broken pool.
        pool._replace(broken)
        pool._replace(broken)

        assert pool.restarts == 1
        assert pool._pool is not broken
    finally:
        pool.shutdown()
