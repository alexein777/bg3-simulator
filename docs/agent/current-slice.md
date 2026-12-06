# Current slice

**L2: Cost per click**

**Status:** `verified` (2026-12-06). The commit follows this file. The plan is in
[`docs/slices/L2-cost-per-click.md`](../slices/L2-cost-per-click.md).

Product owner, 2026-12-06: "Let's start with L2 then".

## Step 1: measured before any change (2026-12-06)

- **Setup:**
  - `scripts/measure_click.py` against the API on port 8001, with
    `BG3SIM_WORKERS=2`, pinned to CPUs 0 and 2 (separate cores in WSL's
    topology), the rate limit off, and the machine idle (load 0.2);
  - the requests are the shared frontend fixtures. A click is the run, then
    its 13–14 AC chart, as the app sends them.

| Example | Precision | Run | Chart | Click | Same click again |
|---|---|---|---|---|---|
| Thief Rogue 4 (3 attacks, Sneak Attack) | Quick | 0.04 s | 0.16 s | 0.21 s | 0.19 s |
| Thief Rogue 4 | Standard | 0.24 s | 1.44 s | 1.68 s | 1.68 s |
| Thief Rogue 4 | Precise | 2.45 s | 1.47 s | 3.92 s | 3.97 s |
| Agonising Warlock 5 (2 beams) | Quick | 0.01 s | 0.08 s | 0.10 s | 0.11 s |
| Agonising Warlock 5 | Standard | 0.13 s | 0.78 s | 0.91 s | 0.92 s |
| Agonising Warlock 5 | Precise | 1.25 s | 0.79 s | 2.04 s | 2.37 s |
| Warlock 5 + Fireball (beams and a save) | Quick | 0.03 s | 0.19 s | 0.22 s | 0.26 s |
| Warlock 5 + Fireball | Standard | 0.28 s | 2.07 s | 2.35 s | 2.20 s |
| Warlock 5 + Fireball | Precise | 2.24 s | 1.76 s | 4.00 s | 3.92 s |

- **Reading:**
  - a Standard click costs under 2.5 s, and a Precise one under 4.1 s, on
    two CPUs;
  - the chart uses both workers, so a Standard click is about 4.5
    CPU-seconds. Two CPUs serve about 25 Standard clicks a minute, or half
    that with A pinned;
  - well under the plan's 10 s threshold, so no new decision is needed;
  - the laptop's cores aren't a server's; L5 reruns the script on the real
    server.
- **Chart turns stay at 10,000 per AC** (D9). Nothing to change, so no D19.
- **Dropped from the plan:** the engine version constant. The cache lives in
  the API process's memory, so a deploy (a new process) always starts it
  empty; no result can outlive the code that made it.

## Step 2: the result cache (design)

- **`api/result_cache.py`:**
  - `ResultCache[V]`, an LRU with a lock;
  - `cache_key(route, body)` is the SHA-256 of the route and the request's
    JSON, or None when the request has no seed (unseeded runs are random by
    design).
- **One cache per route** (`/turns`, `/sweep/ac`), each with
  `BG3SIM_CACHE_ENTRIES` entries (default 256; 0 turns it off).
- **Request order:**
  - the rate limit (`limit_rate`, renamed from L1's `guard_simulation`) still counts every request;
  - then the cache;
  - only a miss takes a simulation slot (L1's gate) and simulates;
  - errors are never cached.
- **The measurement is rerun after:** "Same click again" should drop to a
  few milliseconds.

## Acceptance criteria

As in the plan:
- the measurements recorded (done above);
- a repeated seeded request answered from the cache, byte-identical,
  without simulating;
- unseeded requests never cached;
- the cache bounded;
- seeded totals unchanged;
- both suites green.

## Acceptance evidence (2026-12-06)

1. **Measurements recorded:** before (above) and after (below), also in
   `architecture.md`, "Cost per click".
2. **`test_result_cache.py`** (13 tests):
   - LRU order, refresh on put, 0 entries keeps nothing, hit and miss
     counts;
   - equal seeded requests share a key; a different route, seed or field
     changes it; unseeded has no key;
   - `serve` simulates once per key and every time with no key;
   - a cached answer is served while every slot is busy, while a new
     request gets 503;
   - failures aren't cached.
3. **Over HTTP** (the real service, counted):
   - a repeated `/turns` and `/sweep/ac` simulate once, with identical
     bytes;
   - unseeded, or a different target AC, simulates each time;
   - `BG3SIM_CACHE_ENTRIES=0` turns it off;
   - cached responses equal an uncached app's, byte for byte;
   - cached answers still count toward the rate limit (third request 429,
     one simulation).
4. **Unchanged:**
   - seeded totals (contract and regression tests pass);
   - pytest 493 passed, 100% branch coverage; ruff; format; mypy (110
     files);
   - the frontend isn't touched.
5. **After, on the same two pinned CPUs** (load 1.0):

| Example | Precision | Click | Same click again |
|---|---|---|---|
| Thief Rogue 4 | Quick / Standard / Precise | 0.23 / 1.81 / 2.74 s | 0.00 s |
| Agonising Warlock 5 | Quick / Standard / Precise | 0.12 / 1.31 / 1.50 s | 0.00 s |
| Warlock 5 + Fireball | Quick / Standard / Precise | 0.20 / 2.29 / 2.47 s | 0.00–0.01 s |

   The Precise clicks here reused the Standard chart (same request), so they
   cost only their run.

## Open points (minor)

- A first Precise run (100,000 turns) takes 1.3–2.7 s on one core, because
  `/turns` doesn't use the pool. Acceptable; P3 or a faster engine would
  help (backlog).
- Hit and miss counts exist (`ResultCache.hits`, `misses`), but nothing
  reports them yet. L5's monitoring may want them.

## Immediate next action

L3 (packaging: Docker, Caddy, the smoke test; CI already exists from C1)
when the product owner says go.
