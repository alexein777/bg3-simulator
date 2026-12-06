"""
Answers to seeded simulation requests, kept in memory (roadmap L2).

A seeded request always gets the same answer from the same code, so a repeat
(an example clicked by many visitors, or a run clicked twice) is served
without simulating. An unseeded request is random by design and never cached.
The cache lives in the API process, so a deploy (a new process) starts it
empty, and no answer outlives the code that computed it.
"""

import hashlib
import threading
from collections import OrderedDict
from collections.abc import Callable

from pydantic import BaseModel

from bg3sim.api.throttle import ConcurrencyGate


class ResultCache[V]:
    """The ``max_entries`` most recently used answers; 0 keeps nothing."""

    def __init__(self, max_entries: int) -> None:
        self._max_entries = max_entries
        self._entries: OrderedDict[str, V] = OrderedDict()
        self._lock = threading.Lock()
        self.hits = 0
        self.misses = 0

    def get(self, key: str) -> V | None:
        with self._lock:
            value = self._entries.get(key)
            if value is None:
                self.misses += 1
                return None
            self._entries.move_to_end(key)
            self.hits += 1
            return value

    def put(self, key: str, value: V) -> None:
        if self._max_entries == 0:
            return
        with self._lock:
            self._entries[key] = value
            self._entries.move_to_end(key)
            while len(self._entries) > self._max_entries:
                self._entries.popitem(last=False)

    def __len__(self) -> int:
        return len(self._entries)


def cache_key(route: str, body: BaseModel) -> str | None:
    """
    The cache key for a request to ``route``: a hash of its JSON, or None
    when it has no seed. Pydantic writes a model's JSON in field order, so
    equal requests get equal keys.
    """
    if getattr(body, 'seed', None) is None:
        return None
    return hashlib.sha256(f'{route}\n{body.model_dump_json()}'.encode()).hexdigest()


def serve[V](
    cache: ResultCache[V],
    key: str | None,
    gate: ConcurrencyGate,
    simulate: Callable[[], V],
) -> V:
    """
    The cached answer for ``key``, or a fresh one: ``simulate`` runs in one of
    the server's simulation slots (L1), so a cache hit never waits for a slot.
    A failure isn't cached.
    """
    if key is not None:
        cached = cache.get(key)
        if cached is not None:
            return cached
    with gate.slot():
        result = simulate()
    if key is not None:
        cache.put(key, result)
    return result
