# Current slice

**R0: Clean baseline refactor** (requested by the product owner 2026-11-07)

**Status:** `verified` and committed on branch `feature/clean-baseline` (10 commits, from `chore: Configure strict type...` to `docs: ...`). Each commit passes the test suite on its own, verified in a temporary worktree at that commit.

## Goal

Bring the project to a clean baseline: static checks green, clear layer
boundaries, no known crashes, and high-value tests. All seeded simulation
outputs must stay exactly the same.

## Acceptance criteria

| Criterion | Result |
|---|---|
| `mypy` reports 0 errors (src strict, test bodies checked) | Met. `Success: no issues found in 87 source files` |
| `ruff check .` and `ruff format --check .` are clean | Met |
| pytest green, coverage ≥ 97% | Met. 232 passed, 100% statement and branch coverage. Gate raised from 90% to 95% |
| Bug fixes have regression tests | Met: flat-only damage; over-budget plan → 422; invalid enums → 422; `sweep_ac` with a generator; damage-type labels; budget `pay` raises |
| Frontend typecheck clean with no tracked-file writes; tests green; build OK; artifacts untracked; form split | Met. 16 tests |
| Docs updated | Met: `architecture.md`, `mechanics.md` line references, roadmap, README |
| Seeded outputs identical to before | Met (see evidence) |
| Notebook API kept | Met. All imported names are unchanged; the notebook only reads `SweepRow.metrics.<attr>`, `.summary`, and `.result.damage_per_turn` |

## Verification evidence (2026-11-07)

- **Golden snapshot** (scratch `golden.py`). It covers rogue, fighter with
  GWF+Savage and crit 19, Halfling Luck with advantage and disadvantage,
  conditional steps, and two 11-AC sweeps. It compares per-turn damage,
  per-source and per-type aggregates, natural-roll sequences, all metrics, and
  the formatted summaries. Captured before the refactor and re-run after the
  final change: **identical**.
- **Notebook.** All 19 code cells of `rogue_vs_fighter.ipynb` were run headless
  from a scratch copy (the notebook file itself was not touched). There were no
  errors, and every printed DPR (9.13, 8.75, 10.45, 13.98, 20.09, 14.83, 26.41)
  matches the outputs saved in the notebook.
- **Seeded regression pins** (`tests/scenarios/test_seeded_regression.py`).
  The values were computed by a pristine `HEAD` (67c02aa) worktree, imported
  with site-packages disabled so that only HEAD's package could load. The
  refactored engine produces the same values.
- **Live server.** uvicorn on :8765, sent the UI-shaped payload:

  | Request | Status |
  |---|---|
  | Payload including a flat-only component | 200 |
  | Plan over budget | 422 |
  | Unknown roll mode | 422 |
  | Sweep | 200 |

  The server log had 0 tracebacks.
- **Frontend.**
  - `npm run typecheck` is clean.
  - `npm run test` passes 16 of 16.
  - `vite build` into a scratch directory succeeds.
  - `git status` shows no generated files.
- **Performance, same-load comparison with HEAD at 100k turns.** Simulation is
  within noise. Metrics are about 3× faster.

## Behavior changes (all intentional)

- **Bug fixes:**
  - flat-only damage no longer crashes;
  - user errors return 422 instead of 500;
  - generator ACs work in sweeps;
  - plot labels show damage-type values.
- **Stricter invariants:**
  - `ActionBudget.pay` raises instead of silently not paying;
  - `SourceRef(tags='x')` is rejected;
  - dice modifiers without a pool are rejected;
  - `natural_roll` must be in [1, 20];
  - `TurnPlan()` has no invalid default;
  - the frontend now rejects non-integer seeds and damage with no dice and a
    flat bonus ≤ 0, matching the backend.
- **API surface:**
  - `TurnSimulationMetrics.from_result(...)` replaces
    `TurnSimulationMetrics(...).calculate()`;
  - per-turn metric helper functions were removed, folded into `from_result`;
  - `simulate_attacks` / `AttackSimSummary` were removed as dead code. Only the
    git-ignored, already-broken `notebooks/tmp.ipynb` used them;
  - `RNG.random()` was removed (unused);
  - `DicePool.cap_count` became `DicePool.MAX_COUNT`;
  - `DamageResult` and `AttackBonusRollResult` no longer take `total`, which is
    now derived;
  - the broken `bg3sim` console script was removed.

## Immediate next action

Start S3 (Halfling Luck fidelity, approved under D3) on `feature/halfling-luck`, branched from `feature/clean-baseline`.
