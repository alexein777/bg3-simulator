# Current slice

**P2: Engine hot path (#17), plus equal turns per chart AC**

**Status:** `verified` (2026-11-08). P1 is committed (`4260fa7`); P2 commits
follow this file.

## What changed

- **Engine:**
  - `iter_turns` checks the inputs once, then yields turns. `simulate_turns`
    is a list of them.
  - `resolve_turn` = `check_turn_inputs` + `resolve_checked_turn`. It builds
    its `TurnResult` once, plus one per conditional step.
- **Hot path:**
  - `roll_pool_total` (no `PoolRoll` when there are no modifiers);
  - `ActionBudget.pay` without `dataclasses.replace`;
  - riders only on a hit;
  - list sums;
  - a direct d20 draw;
  - `RNG.randint` → `randrange(a, b + 1)`. A test pins it against
    `random.randint`.
- **Reporting:** `TurnStats`, a running accumulator with one int per turn.
  - Per-source totals are keyed by object id, then merged.
  - `TurnSimulationMetrics.from_result` uses it.
  - The service and sweep workers fold turns into it directly.
- **Frontend:** `chartTurnsPerAc = min(iterations, 10,000)` (D9). The caption
  says "Every AC uses N turns.", or names the target's larger sample at
  Precise.

## Acceptance evidence (2026-11-08)

1. **Seeded outputs unchanged:**
   - the regression pins, the contract totals (162,088) and every existing
     test pass unmodified;
   - the only test edit repoints a mock from `simulate_turns` to `iter_turns`;
   - HTTP rows were identical between the old and new servers.
2. **Speed** (12 paired, alternating rounds):
   - `/turns` at 10,000 turns: 2.0x (median 2,143 → 1,034 ms);
   - one sweep AC: 1.5x;
   - 13 ACs × 10,000 over HTTP: 9.3–11.1 s → 5.8–8.6 s.
3. **Gates:**
   - pytest: 309 tests, 100% branch coverage;
   - ruff, format and mypy (90 files) clean;
   - vitest: 127 tests; `tsc -b` clean.
4. **Live dev server** (the UI's request sequence):
   - Standard: headline about 1 s, chart 4.7–6.9 s later;
   - Quick: 0.1 s, then 0.85 s.

## Open points

- A Standard chart now takes 5–7 s on this laptop. Options, if that's too
  slow:
  - a progressive chart (1,000 turns first, then refined; the shorter run's
    streams are prefixes of the longer one);
  - a lower cap;
  - P3.
- #18: a dead worker breaks sweeps until the server restarts.

## Immediate next action

S7: build comparison (pin A, edit B, and compare the curves).
