# Current slice

**S7: Build comparison (A vs B)**

**Status:** `verified` (2026-11-08). The feature commit follows this file.
D11's reading (stat cards switch the charted statistic) awaits the product
owner's confirmation. D12 (noise flag) is postponed.

## What changed (frontend only)

- **`runs.ts`** (new, pure):
  - `RunRecord`, which now keeps the build and request;
  - `Baseline` (A);
  - `pinBaseline`, `baselineNeedsRun` (structural equality of the compiled
    request), `swapWithBaseline` and `jsonEqual`.
- **`BuildSimulator`:**
  - A run is B's `/turns`, then A's `/turns` if its request under the current
    target and settings changed (D10), then B's chart, then A's chart.
  - A's errors show in the delta and don't affect B.
- **`ResultsPanel`:**
  - **Pin as A**, Swap with A and Unpin (disabled while running);
  - a delta against A ("−5.71 vs A (Thief Rogue 4: 16.21)"), or "Running
    A…", or "Couldn't run A…";
  - the headline and stat cards are toggle buttons that pick the charted
    statistic.
- **`acChart.ts` and `AcChart`:**
  - `ChartPoint` keeps all metrics, and `CHART_STATS` has 7 statistics;
  - the geometry works on `{ac, value}`;
  - the comparison series (A or the previous run) appears in the readout
    ("A 16.21 (−5.71)"), the legend, and the table (A and Change columns);
  - percentages show one decimal.

## Acceptance evidence (2026-11-08)

1. **Tests:** vitest 160 tests, 12 files. New:
   - `runs.test.ts` (13);
   - `ResultsPanel` stat switching, pin, A states, and busy;
   - `AcChart` comparison and a percent statistic;
   - four `BuildSimulator` flows:
     - compare, with A rerun only on a change (fetches counted);
     - unpin;
     - swap, with no rerun;
     - A failure.
2. **Gates:** `tsc -b` clean; `vite build` OK. No backend change.
3. **Real UI** (Windows Chrome headless against the dev servers):
   - Rogue run, Pin as A, Champion Fighter run: "−5.71 vs A (Thief Rogue 4:
     16.21)", with A dashed on the chart;
   - tapping Hit chance gives "64.7% hit chance · A 60.3% (+4.4 pts)";
   - at 390 px, 0 overflowing elements.

## Open points

- D11: confirm the reading.
- D12: explain "noise" (Monte Carlo sampling error) before building a flag.
- A's chart error isn't shown separately: the dashed line is simply missing.

## Immediate next action

U2: saved builds (localStorage), unless the D11 answer changes S7.
