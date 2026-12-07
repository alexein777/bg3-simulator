"""
Server settings read from the environment at startup (roadmap L1). Every value
has a default that is safe for a public server; a bad value stops the app
with a message naming the variable.

- ``BG3SIM_MAX_TURNS``: turns per ``/turns`` run (default 100,000).
- ``BG3SIM_MAX_SWEEP_TURNS``: turns per AC in a sweep (default 10,000).
- ``BG3SIM_MAX_SWEEP_ACS``: ACs per sweep (default 20).
- ``BG3SIM_MAX_TURN_COST``: one turn's estimated cost, in microseconds
  (L1b; default 500; see ``TurnWork``).
- ``BG3SIM_MAX_BODY_BYTES``: a request body's size (L1b; default 131,072,
  128 KB).
- ``BG3SIM_MAX_CONCURRENT``: simulations at once (default: one per sweep
  worker, at least 2).
- ``BG3SIM_QUEUE_SECONDS``: how long a request waits for a free slot before a
  503 (default 10).
- ``BG3SIM_RATE_PER_MINUTE``: simulation requests per client a minute
  (default 60; 0 turns the limit off).
- ``BG3SIM_TRUSTED_PROXIES``: comma-separated addresses or networks of
  reverse proxies whose ``X-Forwarded-For`` is believed (default none).
- ``BG3SIM_CACHE_ENTRIES``: answers to seeded requests kept per route (L2;
  default 256; 0 turns the cache off).
"""

from collections.abc import Mapping
from dataclasses import dataclass, field
from ipaddress import IPv4Network, IPv6Network, ip_network

from bg3sim.application.limits import RequestLimits

type IPNetwork = IPv4Network | IPv6Network


@dataclass(frozen=True, slots=True)
class ServerSettings:
    limits: RequestLimits = field(default_factory=RequestLimits)
    # None: one per sweep worker, at least 2 (see concurrency_slots).
    max_concurrent: int | None = None
    queue_seconds: int = 10
    rate_per_minute: int = 60
    trusted_proxies: tuple[IPNetwork, ...] = ()
    cache_entries: int = 256
    max_body_bytes: int = 131_072

    def concurrency_slots(self, sweep_workers: int) -> int:
        """How many simulations may run at once."""
        if self.max_concurrent is not None:
            return self.max_concurrent
        return max(2, sweep_workers)

    @classmethod
    def from_env(cls, environ: Mapping[str, str]) -> 'ServerSettings':
        defaults = cls()
        limits = defaults.limits
        concurrent = environ.get('BG3SIM_MAX_CONCURRENT', '').strip()
        return cls(
            limits=RequestLimits(
                max_turns=_whole(environ, 'BG3SIM_MAX_TURNS', limits.max_turns, 1),
                max_sweep_turns=_whole(
                    environ, 'BG3SIM_MAX_SWEEP_TURNS', limits.max_sweep_turns, 1
                ),
                max_sweep_acs=_whole(
                    environ, 'BG3SIM_MAX_SWEEP_ACS', limits.max_sweep_acs, 1
                ),
                max_turn_cost=_whole(
                    environ, 'BG3SIM_MAX_TURN_COST', limits.max_turn_cost, 1
                ),
            ),
            max_concurrent=(
                _whole(environ, 'BG3SIM_MAX_CONCURRENT', 1, 1) if concurrent else None
            ),
            queue_seconds=_whole(
                environ, 'BG3SIM_QUEUE_SECONDS', defaults.queue_seconds, 0
            ),
            rate_per_minute=_whole(
                environ, 'BG3SIM_RATE_PER_MINUTE', defaults.rate_per_minute, 0
            ),
            trusted_proxies=_networks(environ, 'BG3SIM_TRUSTED_PROXIES'),
            cache_entries=_whole(
                environ, 'BG3SIM_CACHE_ENTRIES', defaults.cache_entries, 0
            ),
            max_body_bytes=_whole(
                environ, 'BG3SIM_MAX_BODY_BYTES', defaults.max_body_bytes, 1024
            ),
        )


def _whole(environ: Mapping[str, str], name: str, default: int, minimum: int) -> int:
    raw = environ.get(name, '').strip()
    if not raw:
        return default
    if not raw.isdigit() or int(raw) < minimum:
        raise ValueError(
            f'{name} must be a whole number of at least {minimum}, got {raw!r}'
        )
    return int(raw)


def _networks(environ: Mapping[str, str], name: str) -> tuple[IPNetwork, ...]:
    entries = [e.strip() for e in environ.get(name, '').split(',') if e.strip()]
    try:
        return tuple(ip_network(entry, strict=False) for entry in entries)
    except ValueError as exc:
        raise ValueError(
            f'{name} must list IP addresses or networks, got {exc}'
        ) from exc
