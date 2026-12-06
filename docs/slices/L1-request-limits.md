# L1: Request limits

**Status:** done (2026-12-06) · **Size:** M · **Depends on:** nothing. D18.5
can still change the numbers; they're environment variables.

**Built as planned, with two corrections found while building:**
- the app's chart sends 13–14 ACs, not 12;
- the rate limit default is 60 requests a minute, not 30. One click with A
  pinned is 4 requests.

Evidence is in [`history.md`](../roadmap/history.md), entry 33.

## Goal

No single visitor can tie up the server:
- every request has a size cap;
- the server runs a bounded number of simulations at once and turns the rest
  away politely;
- each visitor is rate-limited;
- a crashed sweep worker no longer breaks every later sweep.

## Why

Measured in the code on 2026-12-06:

- **Request size:**
  - `/turns` accepts up to 2,000,000 turns per run
    (`api/schemas/simulation.py`, `iterations: ... le=2_000_000`);
  - `/sweep/ac` accepts up to 40 ACs at that size each
    (`MAX_SWEEP_AC_VALUES = 40`);
  - one request can mean minutes of CPU (known issue #11).
- **Load per click:**
  - one click on Run sends `/turns` plus a 12-AC sweep;
  - with A pinned and changed, it sends twice that (`BuildSimulator.tsx`);
  - the UI's largest preset is 100,000 turns (`ITERATION_PRESETS`), and the
    chart uses at most 10,000 per AC (D9).
- **Where runs execute:**
  - `/turns` runs in FastAPI's thread pool, inside the server process, so all
    runs share one core;
  - sweeps run in a process pool of one worker per CPU (`BG3SIM_WORKERS`).
  - Nothing limits how many run at once.
- **Pool crashes:** if a sweep worker dies, the pool stays broken and every
  later sweep returns 500 (known issue #18).
- **Error messages:** the app shows API errors as raw text: "API request
  failed (503): …" (`api/client.ts`).

## Scope

- **In:**
  - caps on request size;
  - a cap on simultaneous simulations;
  - a per-IP rate limit;
  - a replacement for a broken sweep pool;
  - friendly messages for 422, 429 and 503 in the app.
- **Out:**
  - CPU cost per click and caching (L2);
  - the reverse proxy and container setup (L3). This slice only reads the
    client IP the way it will arrive behind one.

## Design

- **Caps, set by environment variables with safe defaults** (`api/limits.py`,
  read once at startup):
  - `BG3SIM_MAX_TURNS`: 100,000 per `/turns` run (the UI's Precise);
  - `BG3SIM_MAX_SWEEP_TURNS`: 10,000 per chart AC (D9);
  - `BG3SIM_MAX_SWEEP_ACS`: 20 (the app sends 12).
- **How a cap is enforced:**
  - in the application service, as a `UseCaseValidationError` (422), with a
    message naming the limit;
  - the static schema bounds stay as an outer guard;
  - the notebook and engine have no limits: they're API rules only.
- **Simultaneous simulations:**
  - one gate (a semaphore) around `/turns` and `/sweep/ac`, sized by
    `BG3SIM_MAX_CONCURRENT` (default: the number of sweep workers, at least
    2);
  - a request that can't get a slot within `BG3SIM_QUEUE_SECONDS` (default 10)
    gets **503** with `Retry-After` and "The simulator is busy. Try again in
    a few seconds."
  - The sweep pool keeps its size; the gate only stops requests from piling
    up behind it.
- **Rate limit:**
  - a small in-memory sliding window per client IP, with no new dependency.
    It holds because the server is one process (L3 keeps it that way);
  - default 30 simulation requests a minute (`BG3SIM_RATE_PER_MINUTE`). That's
    about 7 clicks a minute with A pinned;
  - over it: **429** with `Retry-After`;
  - `/health` is exempt;
  - the client IP comes from `X-Forwarded-For` only when the request comes
    from a trusted proxy (`BG3SIM_TRUSTED_PROXIES`, default none: use the
    socket address).
- **Broken pool:** on `BrokenExecutor`, the service replaces the pool (in
  `app.state`) and returns a 503 for that request. Later sweeps work again.
- **App messages** (`api/client.ts`):
  - 429: "You're running a lot of simulations. Wait N seconds.";
  - 503: "The simulator is busy…";
  - 422: the server's message.

  An `ApiError` keeps the status, so the run panel can show the right one.

## Acceptance criteria

1. **Caps:**
   - each one returns 422, with its message, one above the limit, and runs
     at the limit;
   - environment overrides work.
2. **Gate:**
   - with the gate full (a slow fake service), a further request waits up
     to the queue time, then gets 503 with `Retry-After`;
   - a slot frees when a request fails.
3. **Rate limit:**
   - request N+1 in a minute gets 429, and it passes again after the window;
   - two IPs are counted apart;
   - `X-Forwarded-For` is used only from a trusted proxy;
   - `/health` isn't counted.
4. **Pool:** after a worker is killed, the next sweep fails with 503 and the
   one after succeeds (a real pool test, like `test_sweep_pool.py`).
5. **App:**
   - a 429 and a 503 show the friendly text, not "API request failed (503)";
   - a test per status.
6. **Unchanged:** every seeded total (contract and regression tests) is
   unchanged; both suites are green; 100% backend coverage holds.

## Open questions

- **D18.5:** the limit values. The recommendation is the defaults above.
