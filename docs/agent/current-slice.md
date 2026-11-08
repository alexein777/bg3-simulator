# Current slice

**E1: download a run as a report**

**Status:** `planned` (2026-11-08).

The product owner chose one self-contained HTML file. It is user-facing, for a
player to keep track of their tests, and should be "as descriptive and as
well designed as" the app. The acceptance criteria are still being planned.

## Done before this: D12, the margin of error (verified 2026-11-08)

The headline shows the average's 95% margin, for example "16.21 ±0.14"
(`meanMargin` in `runs.ts`). The run line says what the ± means, and a
tooltip says more.

Evidence:

- vitest: 204 tests pass;
- `tsc -b` is clean;
- real Chrome screenshots at 1280 px and 390 px show the margin.

## Immediate next action

Plan E1's contents, acceptance criteria and file areas, then build it.
