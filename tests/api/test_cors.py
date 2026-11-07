import pytest
from fastapi.testclient import TestClient

from bg3sim.api.app import create_app


def test_health_allows_local_vite_origin() -> None:
    client = TestClient(create_app())

    response = client.get('/health', headers={'Origin': 'http://localhost:5173'})

    assert response.status_code == 200
    assert response.headers['access-control-allow-origin'] == 'http://localhost:5173'


def test_cors_origins_can_be_overridden_by_environment(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv('BG3SIM_CORS_ORIGINS', ' http://example.test , ,')
    client = TestClient(create_app())

    allowed = client.get('/health', headers={'Origin': 'http://example.test'})
    default = client.get('/health', headers={'Origin': 'http://localhost:5173'})

    assert allowed.headers['access-control-allow-origin'] == 'http://example.test'
    assert 'access-control-allow-origin' not in default.headers
