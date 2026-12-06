# L2: Cost per click

**Status:** done (2026-12-06) · **Size:** M · **Depends on:** L1 (the gate and caps)

**Outcome:**
- **Measured:** a first Standard click costs 0.9–2.4 s on two CPUs, and a
  Precise one 2.0–4.0 s, so charts stay at 10,000 turns per AC (no D19);
- **the cache:** the same click again takes 0.00–0.01 s;
- **dropped:** the engine version constant (design item 4), because the
  cache is in-process and empties on every deploy.

Numbers are in [`architecture.md`](../architecture/architecture.md#cost-per-click-measured-2026-12-06-l2).

## Goal

One click on Run costs a bounded, measured amount of server CPU, and running
the same seeded request again costs nothing.

## Why

- One click is a run plus 12 chart ACs, at up to 10,000 turns each.
- On this laptop (i5-1335U, under WSL2), a Standard chart for a 3-attack
  build took 5–7 s with the 12-worker pool (known issue #17). Before P2 it
  took 11–30 s.
- A 2-vCPU server has a sixth of those workers, so a click could take tens of
  seconds while several visitors share it.
- Seeded results are deterministic for an engine version (a tested contract),
  so an identical seeded request always gives an identical answer. The
  examples and repeated runs are the most common requests, and are free to
  reuse.

## Scope

- **In:**
  - measuring on a 2-vCPU setup;
  - a bounded result cache;
  - the chart's turns per AC, chosen from the measurements;
  - recording the numbers.
- **Out:**
  - a faster engine (vectorized), or running it in the browser (Pyodide).
    These are backlog items, taken only if the numbers here say the server
    can't keep up.

## Design

1. **Measure first.**
   - Run the API with `BG3SIM_WORKERS=2`, on two cores
     (`taskset -c 0,1`). For each example build (Rogue, Fighter, Warlock),
     time one click at Quick, Standard and Precise: the run plus its sweep.
   - Record the numbers in
     [`docs/architecture/architecture.md`](../architecture/architecture.md),
     "Performance".
2. **Result cache** (`application/cache.py`):
   - an in-memory LRU, keyed by the canonical JSON of a seeded request (the
     endpoint, the request body, and an engine version constant);
   - unseeded requests are never cached;
   - bounded by entries (`BG3SIM_CACHE_ENTRIES`, default 512; a response is a
     few KB);
   - a cache hit skips the gate (L1), but still counts toward the rate limit;
   - responses are identical with or without the cache. A test proves it.
3. **Chart turns.** From the measurements, keep 10,000 per AC (D9), or lower
   it for the public site with an environment variable the app reads from
   `/health`. If lowered, recompute D9's margin table and record it as D19.
4. **Engine version.** A constant (`bg3sim.ENGINE_VERSION`) that changes
   whenever seeded numbers change, so a deploy never serves an old result. The
   seeded regression test reminds the next person to bump it.

## Acceptance criteria

1. The measured times are recorded, per build and precision, at 2 workers.
2. **Cache:**
   - a repeated seeded request returns a byte-identical body without
     simulating (a call counter on a fake);
   - an unseeded one always simulates;
   - the cache never grows past its limit;
   - a new engine version misses.
3. **Chart turns:** the chosen value and its margin are recorded (D19 if
   changed); the app and the API agree on it.
4. **Unchanged:** every seeded total; both suites green.

## Open questions

- If a Standard click takes over about 10 s at 2 workers, the options are:
  - a 4-vCPU server (about double the price);
  - fewer chart turns;
  - the faster-engine backlog item.

  The product owner picks.
