# Current slice

**P2: Engine hot path (#17)**

**Status:** `in_progress` (2026-11-08). P1 is verified and committed.

**Goal:** single-core turns at least 2x faster, with every seeded output
unchanged. Then the chart uses the run's turns at every AC, up to 10,000 (D9).

## Acceptance criteria

1. The seeded regression pins and contract totals are unchanged, and so are
   all existing tests. RNG draw order is part of the contract.
2. The 10,000-turn Thief Rogue run is at least 2x faster, measured on the same
   machine before and after.
3. No rule or API change.
4. Chart: `chartTurnsPerAc(iterations) = min(iterations, 10,000)`, with the
   caption updated. The Standard chart's time is measured over HTTP.

## P1 evidence (2026-11-08)

- **Gates:**
  - pytest: 299 tests, 100% branch coverage;
  - ruff, format and mypy (90 files) clean.
- **Tests:**
  - a real two-worker pool equals the serial sweep, in scenarios and through
    the API lifespan;
  - the pool is shut down on exit.
- **Live dev server** (12 workers): the 13-AC sweep is identical to serial,
  1.24 s vs about 2 s.
- **Separate server** (13 ACs, serial vs 12 workers):
  - at 1,000 turns per AC: 1.9–2.1 s vs 1.0–1.5 s;
  - at 10,000 turns per AC: 21–30 s vs 11–12 s.

## Immediate next action

Profile `resolve_turn` → `resolve_attack` → `roll_damage` and the per-roll
value objects. Optimize without changing the order of draws.
