# Current slice

**P1: Parallel AC sweep**

**Status:** `planned` (2026-11-08). It waits for the product owner to confirm
the speed plan. S6 is verified and committed (`b97305a`..`9e3c75c`).

**Goal:** `/sweep/ac` simulates its ACs in parallel worker processes, and the
rows are bit-identical to today's serial sweep.

## Measurements behind the plan (2026-11-08, this laptop)

Hardware: an i5-1335U, a 15 W chip with 2 performance cores and 8 efficiency
cores, under WSL2 with 12 vCPUs. Workload: the Thief Rogue fixture at AC 16.

| What | Measured |
|---|---|
| 10,000 turns, serial | 1.4–2.0 s (140–200 µs per turn) |
| Metrics plus breakdown for 10,000 turns | about 0.17 s (about 8%) |
| Pickling the full `TurnsSimResult` (10,000 turns) | 3.6 MB; about 2.5 s to dump and 2.3 s to load, slower than simulating it |
| Pickling one AC's metrics | 170 B |
| Process pool cold start | 1.7–3.7 s (forkserver or spawn); a warm pool costs milliseconds |
| Throughput with 1, 2, 4, 6 or 12 workers | 6.2k, 6.6k, 8.5k, 11.8k, 11.6k turns per second; with GC off it peaks at about 14k |
| 14 ACs × 10,000 turns, 12 workers, warm | 12–16 s; serial is about 20–28 s |
| The same dice as bare Python ints | 11 µs per turn, 12x faster than the engine |

Conclusions:

- **Processes give at most about 2x on this machine.** All-core clocks drop
  sharply, and most of the cores are efficiency cores. A desktop with more
  performance cores would scale further.
- **Workers must return metrics, never results.** Pickling the result costs
  more than simulating it.
- **Parallelizing metrics on their own doesn't pay.** They're about 8% of the
  work, and they come for free when each worker computes its own AC's metrics.
- **The engine is the bigger lever.** That's P2, and it composes with P1.

Estimates for a Standard chart with 10,000 turns at each of 13 ACs:

| Setup | Estimate |
|---|---|
| Today | about 20 s |
| P1 | about 10 s |
| P1 + P2, if the engine gets 3x faster | about 3–4 s |

## Acceptance criteria

1. For the same seed, rows from a real two-worker pool equal the serial
   `sweep_ac_seeded` rows, every metric included.
2. A worker returns only `(ac, metrics)`, never a `TurnsSimResult`.
3. There is one persistent pool per app:
   - created at startup in a spawn or forkserver context (never fork in a
     threaded server) and shut down on exit;
   - `BG3SIM_WORKERS` sets its size; the default is the CPU count, and `1`
     means serial, in-process.
4. Failures map to 422 and 500 exactly as they do today.
5. Chart iterations don't change yet. Equal turns per AC comes at the end of
   P2, once its timing is measured.
6. Record the before and after wall time of the Standard chart sweep on this
   laptop.

## Planned file areas

- `scenarios/sweep.py`: a module-level, picklable per-AC job, and a sweep
  that takes a `map`-like callable. The default `map` keeps it serial and pure.
- `application/services/simulation_service.py`: receives the map or executor.
- `api/app.py` (lifespan) and `api/dependencies.py`: own the pool.
- Tests:
  - the serial path everywhere;
  - one real-pool equivalence test;
  - the API lifespan.
- `docs/architecture.md`.

## Immediate next action

Confirm the plan with the product owner: P1, then P2, with P3 optional (D8)
and D9 for Precise. Then build P1.
