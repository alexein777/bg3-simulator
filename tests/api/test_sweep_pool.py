"""The API's process pool for AC sweeps: configuration, lifespan, and wiring."""

from concurrent.futures import ProcessPoolExecutor

import pytest
from fastapi.testclient import TestClient

from bg3sim.api.app import create_app
from tests.support import InlineExecutor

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
        assert isinstance(pool, ProcessPoolExecutor)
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
