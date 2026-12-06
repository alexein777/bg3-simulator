"""
Server capacity limits (roadmap L1): how many simulations run at once, and how
many requests one client may send a minute. Both say "try again later" with a
``Retry-After`` time rather than queueing without bound.
"""

import math
import threading
import time
from collections import deque
from collections.abc import Callable, Iterator, Sequence
from contextlib import contextmanager
from ipaddress import ip_address

from fastapi import Request

from bg3sim.api.settings import IPNetwork

WINDOW_SECONDS = 60.0
# How often (in checks) the rate limiter forgets clients that went quiet.
_CLEANUP_EVERY = 256


class RetryLaterError(Exception):
    """The request can't be served now; ``retry_after`` is in whole seconds."""

    def __init__(self, message: str, retry_after: int) -> None:
        super().__init__(message)
        self.retry_after = retry_after


class RateLimitedError(RetryLaterError):
    """The client sent too many simulation requests this minute (429)."""


class ServerBusyError(RetryLaterError):
    """Every simulation slot stayed busy for the whole wait (503)."""


class ConcurrencyGate:
    """At most ``slots`` simulations at once; a request waits up to ``wait_seconds``."""

    def __init__(self, slots: int, wait_seconds: float) -> None:
        if slots < 1:
            raise ValueError('slots must be at least 1')
        self._slots = threading.BoundedSemaphore(slots)
        self._wait_seconds = wait_seconds

    @contextmanager
    def slot(self) -> Iterator[None]:
        if not self._slots.acquire(timeout=self._wait_seconds):
            raise ServerBusyError(
                'The simulator is busy with other runs. Try again in a few seconds.',
                retry_after=5,
            )
        try:
            yield
        finally:
            self._slots.release()


class RateLimiter:
    """
    A sliding one-minute window per client: at most ``per_minute`` requests.
    ``per_minute=0`` turns it off. Thread-safe; the state is in memory, which
    holds because the API runs as one process.
    """

    def __init__(
        self, per_minute: int, clock: Callable[[], float] = time.monotonic
    ) -> None:
        self._per_minute = per_minute
        self._clock = clock
        self._lock = threading.Lock()
        self._requests: dict[str, deque[float]] = {}
        self._checks = 0

    def check(self, client: str) -> None:
        """Count a request from ``client``, or raise if it's over the limit."""
        if self._per_minute == 0:
            return
        with self._lock:
            now = self._clock()
            self._checks += 1
            if self._checks % _CLEANUP_EVERY == 0:
                self._forget_quiet_clients(now)
            times = self._requests.setdefault(client, deque())
            while times and times[0] <= now - WINDOW_SECONDS:
                times.popleft()
            if len(times) >= self._per_minute:
                wait = math.ceil(times[0] + WINDOW_SECONDS - now)
                raise RateLimitedError(
                    "You're running simulations faster than the server allows. "
                    f'Try again in {wait} seconds.',
                    retry_after=wait,
                )
            times.append(now)

    @property
    def clients(self) -> int:
        """How many clients are remembered (for tests and monitoring)."""
        return len(self._requests)

    def _forget_quiet_clients(self, now: float) -> None:
        quiet = [
            client
            for client, times in self._requests.items()
            if not times or times[-1] <= now - WINDOW_SECONDS
        ]
        for client in quiet:
            del self._requests[client]


def client_address(request: Request, trusted_proxies: Sequence[IPNetwork]) -> str:
    """
    Who sent the request: the socket's peer address, or, when the peer is a
    trusted reverse proxy, the last address in ``X-Forwarded-For`` that isn't
    one of the trusted proxies. Untrusted peers can't choose their own key by
    sending the header.
    """
    peer = request.client.host if request.client else 'unknown'
    forwarded = request.headers.get('x-forwarded-for')
    if not forwarded or not _is_trusted(peer, trusted_proxies):
        return peer
    hops = [hop.strip() for hop in forwarded.split(',') if hop.strip()]
    for hop in reversed(hops):
        if not _is_trusted(hop, trusted_proxies):
            return hop
    return hops[0] if hops else peer


def _is_trusted(address: str, trusted_proxies: Sequence[IPNetwork]) -> bool:
    try:
        ip = ip_address(address)
    except ValueError:
        return False
    return any(ip in network for network in trusted_proxies)
