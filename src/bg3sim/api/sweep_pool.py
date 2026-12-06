"""
The API's process pool for AC sweeps. If a worker process dies (for example,
killed for using too much memory), a ``ProcessPoolExecutor`` stays broken and
fails every later job. ``SweepPool`` replaces it, so only the request that hit
the crash fails (roadmap L1, known issue #18).
"""

import threading
from collections.abc import Callable, Iterable, Iterator
from concurrent.futures import BrokenExecutor, Executor, Future, ProcessPoolExecutor
from multiprocessing import get_context
from typing import Any

from bg3sim.scenarios.sweep import prepare_worker


class SweepPool(Executor):
    """A process pool of ``workers`` spawned processes that heals after a crash."""

    def __init__(self, workers: int) -> None:
        self._workers = workers
        self._lock = threading.Lock()
        self._pool = self._start()
        self.restarts = 0

    def submit[**P, T](
        self, fn: Callable[P, T], /, *args: P.args, **kwargs: P.kwargs
    ) -> Future[T]:
        pool = self._pool
        try:
            return pool.submit(fn, *args, **kwargs)
        except BrokenExecutor:
            self._replace(pool)
            raise

    def map[T](
        self,
        fn: Callable[..., T],
        *iterables: Iterable[Any],
        timeout: float | None = None,
        chunksize: int = 1,
    ) -> Iterator[T]:
        pool = self._pool
        try:
            # Collected here, so a crash surfaces (and heals) inside this call.
            results = list(
                pool.map(fn, *iterables, timeout=timeout, chunksize=chunksize)
            )
        except BrokenExecutor:
            self._replace(pool)
            raise
        return iter(results)

    def shutdown(self, wait: bool = True, *, cancel_futures: bool = False) -> None:
        self._pool.shutdown(wait=wait, cancel_futures=cancel_futures)

    def _start(self) -> ProcessPoolExecutor:
        # Spawn, not fork: forking a threaded server is unsafe.
        pool = ProcessPoolExecutor(
            max_workers=self._workers, mp_context=get_context('spawn')
        )
        # Start every worker now, so the first sweep doesn't wait for imports.
        for _ in range(self._workers):
            pool.submit(prepare_worker)
        return pool

    def _replace(self, broken: ProcessPoolExecutor) -> None:
        """Swap in a new pool, once per broken one even if many threads saw it."""
        with self._lock:
            if self._pool is not broken:
                return
            broken.shutdown(wait=False, cancel_futures=True)
            self._pool = self._start()
            self.restarts += 1
