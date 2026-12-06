# Current slice

**L1: Request limits**

**Status:** `verified` (2026-12-06). The commit follows this file. The plan is in
[`docs/slices/L1-request-limits.md`](../slices/L1-request-limits.md).

Product owner, 2026-12-06: "After that, we will start with L1".

## Decisions made while planning (within the plan, no product change)

- **Corrections to the plan:**
  - the app's chart sends 13–14 ACs (10–36 in even steps, plus an odd
    target, minus the target), not 12. The 20-AC cap still leaves room;
  - the rate limit default is 60 simulation requests a minute, not 30. One
    click with A pinned is 4 requests, so 60 allows 15 clicks a minute.
    `BG3SIM_RATE_PER_MINUTE=0` turns it off (for local development).
- **Layers:**
  - the request-size caps are use-case rules: `RequestLimits` in
    `application/limits.py`, enforced by `SimulationService` (422);
  - server capacity is API-level: `api/throttle.py` holds the concurrency
    gate, the rate limiter and the client IP, wired as a FastAPI dependency
    on both simulation routes. `/health` is untouched;
  - environment settings live in `api/settings.py`.
- **Retry-After:**
  - 429 and 503 carry it;
  - CORS exposes it (`expose_headers`), so the dev app on another port can
    read it;
  - the API's messages are written for players, and the app shows them.
- **Broken pool:**
  - `api/sweep_pool.py`'s `SweepPool` wraps the process pool and replaces it
    when it breaks, once per break, under a lock;
  - the service turns `BrokenExecutor` into a new `UseCaseUnavailableError`
    (503, retry after 1 s).
- **App errors** (`api/client.ts`):
  - an `ApiError` keeps the status and `Retry-After`;
  - the message is the API's `error.message` when the body is the API's
    JSON error, and otherwise the old "API request failed (N): …" text. Two
    existing tests rely on that text.

## Acceptance criteria

As in the plan, items 1–6.

## Acceptance evidence (2026-12-06)

1. **Caps** (`test_simulation_service.py`, `test_limits_api.py`):
   - runs and sweeps at the limit pass;
   - one over each cap gives 422 with "A run can simulate at most 300
     turns; this one asked for 301." (and the per-AC and AC-count
     messages);
   - the defaults fit everything the app sends (Precise, 14 ACs);
   - the limits must be positive.
2. **Gate** (`test_throttle.py`, `test_limits_api.py`):
   - a held slot makes the next request 503 `server_busy` with
     `Retry-After: 5`, and after release it's 200;
   - a slot comes back when the simulation fails;
   - a waiting request gets the slot when it frees.
3. **Rate limit:**
   - 3 a minute, then 429 with the exact wait (30 s, on a fake clock), then
     free again;
   - clients are counted apart; 0 turns it off; quiet clients are
     forgotten;
   - over HTTP: 429 `rate_limited` with `Retry-After` 1–60, and `/health`
     is unaffected;
   - behind a trusted proxy, two players get separate limits;
   - `client_address`: 10 cases (no proxy, a trusted chain, an untrusted
     peer, non-addresses, no client);
   - settings: defaults, every override, 6 bad values naming their variable.
4. **Pool** (`test_sweep_pool.py`), with real spawned processes:
   - a worker killed by `os._exit` gives `BrokenProcessPool`, one restart,
     then working;
   - the submit path heals a pool that broke elsewhere;
   - two reports of the same crash replace it once.

   Over HTTP: a crashing executor gives 503 `service_unavailable`,
   `Retry-After: 1`.
5. **App** (`client.test.ts`, 6 tests; `BuildSimulator.test.tsx`):
   - the API's messages and `Retry-After` reach `ApiError`;
   - non-API bodies keep "API request failed (N): …", so the two older
     tests still pass;
   - a 429 run shows the server's sentence, with no "API request failed".
6. **Unchanged:**
   - every seeded total (contract and regression tests);
   - backend: 478 passed, 100% branch coverage, ruff, format, mypy (108
     files);
   - frontend: 451/451, `tsc -b`, `vite build` (229.1 kB).
7. **A real uvicorn on port 8001**, run from a script, with the user's
   servers not running:
   - 60,000 turns at a 50,000 cap gave 422 with the message;
   - request 5 at 4 a minute gave 429, `Retry-After: 59`;
   - with one of 2 workers killed by `kill -9`, the next sweep gave 503
     "…was restarted. Run the simulation again." and the one after gave
     200, on new worker PIDs.

## Open points (minor)

- Requests waiting for a slot hold one of FastAPI's 40 worker threads for up
  to 10 s; at hobby scale that's fine. The proxy timeout (L3) bounds it.
- `/turns` runs share one core (the GIL); only sweeps use the pool. L2
  measures whether that matters.

## Immediate next action

L2 (cost per click) when the product owner says go.
