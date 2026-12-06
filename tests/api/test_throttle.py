"""The concurrency gate, the rate limiter and client addresses (roadmap L1)."""

import threading
from ipaddress import ip_network
from typing import Any

import pytest
from starlette.requests import Request

from bg3sim.api.throttle import (
    ConcurrencyGate,
    RateLimitedError,
    RateLimiter,
    ServerBusyError,
    client_address,
)


class FakeClock:
    def __init__(self) -> None:
        self.now = 1_000.0

    def __call__(self) -> float:
        return self.now


# --- Concurrency gate ------------------------------------------------------------


def test_a_free_slot_is_taken_and_given_back() -> None:
    gate = ConcurrencyGate(slots=1, wait_seconds=0)

    with gate.slot(), pytest.raises(ServerBusyError) as exc_info:  # noqa: SIM117
        with gate.slot():
            pass  # pragma: no cover

    assert exc_info.value.retry_after == 5
    assert 'busy' in str(exc_info.value)
    with gate.slot():
        pass


def test_a_slot_is_given_back_when_the_simulation_fails() -> None:
    gate = ConcurrencyGate(slots=1, wait_seconds=0)

    with pytest.raises(RuntimeError), gate.slot():
        raise RuntimeError('simulation failed')

    with gate.slot():
        pass


def test_a_request_waits_for_a_slot_to_free_up() -> None:
    gate = ConcurrencyGate(slots=1, wait_seconds=5)
    holding, release = threading.Event(), threading.Event()

    def hold() -> None:
        with gate.slot():
            holding.set()
            release.wait()

    holder = threading.Thread(target=hold)
    holder.start()
    holding.wait()
    threading.Timer(0.05, release.set).start()

    with gate.slot():
        pass
    holder.join()


def test_a_gate_needs_a_slot() -> None:
    with pytest.raises(ValueError, match='slots must be at least 1'):
        ConcurrencyGate(slots=0, wait_seconds=1)


# --- Rate limiter ----------------------------------------------------------------


def test_a_client_gets_its_limit_per_minute_then_waits() -> None:
    clock = FakeClock()
    limiter = RateLimiter(per_minute=3, clock=clock)

    for _ in range(3):
        limiter.check('a')
        clock.now += 10
    with pytest.raises(RateLimitedError) as exc_info:
        limiter.check('a')

    # The first request (30 s ago) leaves the window in 30 s.
    assert exc_info.value.retry_after == 30
    assert 'Try again in 30 seconds' in str(exc_info.value)
    clock.now += 30
    limiter.check('a')


def test_clients_are_counted_apart() -> None:
    limiter = RateLimiter(per_minute=1, clock=FakeClock())

    limiter.check('a')
    limiter.check('b')

    with pytest.raises(RateLimitedError):
        limiter.check('a')


def test_zero_turns_the_limit_off() -> None:
    limiter = RateLimiter(per_minute=0, clock=FakeClock())

    for _ in range(1_000):
        limiter.check('a')

    assert limiter.clients == 0


def test_clients_that_went_quiet_are_forgotten() -> None:
    clock = FakeClock()
    limiter = RateLimiter(per_minute=1_000, clock=clock)
    for n in range(200):
        limiter.check(f'quiet-{n}')
    clock.now += 61

    # The cleanup runs every 256 checks; this crosses one.
    for _ in range(60):
        limiter.check('active')

    assert limiter.clients == 1


# --- Client addresses ------------------------------------------------------------

PROXY = (ip_network('172.18.0.0/16'),)


def _request(peer: str | None, forwarded: str | None = None) -> Request:
    headers = [(b'x-forwarded-for', forwarded.encode())] if forwarded else []
    scope: dict[str, Any] = {
        'type': 'http',
        'headers': headers,
        'client': (peer, 50_000) if peer else None,
    }
    return Request(scope)


@pytest.mark.parametrize(
    ('peer', 'forwarded', 'trusted', 'expected'),
    [
        # No proxy configured: the socket's peer, whatever the header says.
        ('203.0.113.9', '198.51.100.1', (), '203.0.113.9'),
        # A trusted proxy: the last address it didn't add itself.
        ('172.18.0.2', '198.51.100.1', PROXY, '198.51.100.1'),
        ('172.18.0.2', '6.6.6.6, 198.51.100.1, 172.18.0.5', PROXY, '198.51.100.1'),
        # An untrusted peer can't pick its own key with the header.
        ('203.0.113.9', '198.51.100.1', PROXY, '203.0.113.9'),
        # A trusted proxy without the header, or with only trusted hops.
        ('172.18.0.2', None, PROXY, '172.18.0.2'),
        ('172.18.0.2', '172.18.0.7', PROXY, '172.18.0.7'),
        ('172.18.0.2', ' , ', PROXY, '172.18.0.2'),
        # Names that aren't addresses are never trusted.
        ('testclient', '198.51.100.1', PROXY, 'testclient'),
        ('172.18.0.2', 'not-an-ip', PROXY, 'not-an-ip'),
        (None, None, (), 'unknown'),
    ],
)
def test_client_address(
    peer: str | None, forwarded: str | None, trusted: Any, expected: str
) -> None:
    assert client_address(_request(peer, forwarded), trusted) == expected
