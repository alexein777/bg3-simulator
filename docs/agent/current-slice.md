# Current slice

**U1: Build-based simulator UI (absorbed S5)**

**Status:** `verified`. Built on branch `feature/ux-redesign` (4 commits) and
merged into `master`.

## What changed

- **API** (`71d671f`):
  - `attack.once_per_turn_damage` (Sneak Attack riders);
  - `damage component.dice_modifiers` (`great_weapon_fighting`,
    `savage_attacker`, always applied in BG3 order);
  - the turn response has `damage_by_source`, the mean damage per turn for
    each source.
- **Build model** (`75b8ea6`, `frontend/src/features/build/`):
  - BG3 rules, a 31-weapon catalog, the build state with pure transitions,
    compile, validate, and presets (Thief Rogue 4, Champion Fighter 4);
  - a hand-written request fixture shared with a backend contract test.
- **UI** (`f198a33`):
  - panels for Character, Equipment, Your turn (pips, attack cards), Target,
    Simulation and Results (headline, change, stat tiles, breakdown);
  - a dark theme with reusable primitives in `src/components/ui/`;
  - the old component form is deleted.
- **Docs:** "UI build rules" in `docs/mechanics.md` (each rule with its
  evidence class), plus updates to architecture, README, and the roadmap
  (D7 for review).

## Acceptance evidence (2026-11-08)

1. **Contract.** The compiled Thief Rogue fixture, without Sneak Attack, gives
   total 90,682, identical to the old hand-built quickstart (mean 9.07). With
   Sneak Attack it gives 16.21 (analytic estimate 16.17). Checked by
   `tests/api/test_frontend_contract.py` and `compile.test.ts`.
2. **Gates:**
   - pytest: 275 tests, 100% branch coverage;
   - ruff, format and mypy (89 files) clean;
   - vitest: 93 tests; `tsc -b` clean;
   - `vite build` OK.
   - Commit `75b8ea6` was checked on its own in a clean worktree: tsc and 91
     tests passed.
3. **Real UI** (the running dev servers, headless Chrome screenshots):
   - Run without the ally gives 9.07, and with the ally 16.21, shown as
     "+7.14 vs previous run". The breakdown rows add up to the mean.
   - At 390 px width nothing overflows. The steppers were fixed after the
     first phone screenshot.

## Open points

- D7 project choices need product-owner review (see the roadmap).
- U1 adds no persistence: a page reload resets the build (#16, slice U2).

## Immediate next action

S6: damage vs AC for the current build (sweep for custom plans, plus a chart).
