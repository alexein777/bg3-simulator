# Current slice

**S7: Build comparison (A vs B)**

**Status:** `verified` (2026-11-08). The commits are `86c7cc5` (comparison)
and the chart-tabs follow-up. D11 is clarified: tabs under the chart, with DPT
as the default. D12 (noise flag) is postponed.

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
  - the headline and stat cards stay plain displays, and DPT is the default
    chart.
- **`acChart.ts` and `AcChart`:**
  - `ChartPoint` keeps all metrics. `CHART_STAT_LIST` has 8 statistics, and
    tabs under the chart switch between them (`SegmentedControl`, now with
    an optional class and option tooltips): DPT, Median, p90, p95, Max,
    Hit %, Crit %, Whiffed %;
  - the geometry works on `{ac, value}`;
  - the comparison series (A or the previous run) appears in the readout
    ("A 16.21 (−5.71)"), the legend, and the table (A and Change columns);
  - percentages show one decimal.

## Acceptance evidence (2026-11-08)

1. **Tests:** vitest 161 tests, 12 files. New:
   - `runs.test.ts` (13);
   - `ResultsPanel`: stat tabs (including keeping the tab for the next run),
    pin, A states, and busy;
  - `AcChart` tab order, tooltips and `onStatChange`;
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
   - the p95 tab gives "24 p95 damage · A 27 (−3.0)";
   - at 390 px the tabs wrap to two lines, with 0 overflowing elements.

## Open points

- D12: explain "noise" (Monte Carlo sampling error) before building a flag.
- A's chart error isn't shown separately: the dashed line is simply missing.

## Immediate next action

U2: saved builds (localStorage).
