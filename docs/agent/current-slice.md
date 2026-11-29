# Current slice

**S11d: save statistics in the results**

**Status:** `verified` (2026-11-29). The commit follows this file.

**Goal:** the results show the save statistics (failed saves, damage per
save) as their own group, and an empty attack statistic (a turn with no
attack rolls) shows as empty rather than 0%. A turn of only saves can run.

Product owner, 2026-11-29: "Go" (S11d, after S11c).

## Design

- **`api/types.ts`:** `TurnMetrics` gains `failed_save_rate` and
  `mean_damage_per_save`; the four attack rates become `number | null`.
- **`acChart.ts`:**
  - a `Statistic` base type (id, description, column, unit, value). The
    value is `number | null`, and units are `average` (2 decimals),
    `damage` or `percent`. `ChartStat` extends it with the chart's text;
  - `SAVE_STAT_LIST` holds the failed saves and damage per save;
  - `plotPoints` drops empty values;
  - `formatStat` and `formatChange` go by unit, not by the `mean` id.
- **Saves get no chart tab:** a save doesn't depend on AC, so its line would
  be flat. The tile says "the same at every AC".
- **Results tiles (`StatGrid`):**
  - Hit and Crit chance show "–" with "no attack rolls";
  - a "Saving throws" group (Failed saves, Damage per save) shows when the
    run made saves;
  - the report uses the same component.
- **Live chart:**
  - tabs with no values are disabled (`SegmentOption.disabled`), and the
    chart falls back to DPT;
  - the DPT readout names the hit chance and failed saves when they exist.
- **Report:**
  - the comparison table gets save rows when either run made saves, and
    "–" for empty values;
  - a stat chart with no values says why;
  - the AC tables show "–".
- **Validation:** S11c's temporary block on turns of only saves is removed.

## Acceptance criteria

1. acChart: formatting by unit (unchanged output for existing stats);
   `plotPoints` skips nulls; the save stats read the metrics.
2. Results panel:
   - save tiles appear only with saves;
   - an empty hit or crit chance shows "–";
   - disabled tabs and the DPT fallback;
   - the readout.
3. Report:
   - save tiles;
   - comparison rows, with "–" where empty;
   - no crash on a save-only run, and the "doesn't apply" text;
   - tables.
4. UI: the Warlock's spell becomes a save, the turn runs, and the request
   and results are right.
5. Gates are green, and a real Chrome check (save-only, desktop and 390 px).

## Acceptance evidence (2026-11-29)

1. **`acChart.test.ts`:**
   - the existing format tests pass unchanged after `mean` moved to the
     `average` unit;
   - `plotPoints` skips empty values;
   - the save stats read as "60.3%" and "22.36", with changes "−1.23" and
     "+5.0 pts";
   - an empty value is "–" for any unit.
2. **`AcChart.test.tsx`** (3 tests):
   - a save-only chart disables Hit % and Crit %, keeps DPT, and reads out
     "60% failed saves" with no hit chance;
   - a picked hit chance falls back to DPT;
   - a save-only A draws no comparison line or readout on the hit chance.

   **`ResultsPanel.test.tsx`** (2 tests): no save group without saves; with
   saves, the two tiles and "– no attack rolls" for hit and crit.
3. **`renderReport.test.ts`** (3 tests), a save-only Fireball run against
   the Fighter:
   - the save tiles and dashes;
   - 10 comparison rows, with "–" where a run has no value;
   - the hit chart says "Agonising Warlock 5's turn makes no attack rolls,
     so it has no hit chance." with no SVG;
   - the crit table has dashes.
4. **`BuildSimulator.test.tsx`:** switching the Warlock's spell to a save
   leaves Run enabled. One `save` step is sent, and the results show the
   Saving throws group, two "no attack rolls", a disabled Hit %, and "60%
   failed saves". `validate.test.ts`: a save-only turn is valid.
5. **Gates:**
   - vitest 374/374 in 18 files; `tsc -b`; `vite build` (main bundle 221.4
     kB, was 220.3);
   - backend unchanged: pytest 433 passed.
6. **Real Chrome, against the user's servers** (a save-only 8d6 Fireball vs
   DEX +2):
   - 22.39 ±0.16 per turn, against an analytic 22.30;
   - hit and crit "–" with "no attack rolls";
   - Saving throws: 60.4% failed, 22.39 per save;
   - a flat DPT line, the readout "60% failed saves", and dimmed Hit % and
     Crit % tabs;
   - at 390 px the tiles stack two per row, and the tabs wrap;
   - the harness and the Chrome profiles are removed.
   - A mixed turn (attacks and saves) was checked in Chrome in S11c, before
     this slice's tiles. Here it's covered by the comparison test (an
     attacking A next to a save-only run) and the API test that reports
     both groups.

## Open points (minor)

- The page has two "Saving throws" headings: the Target panel's bonuses and
  the Results group. Each is clear in its own panel.
- From S11c, now in the roadmap backlog: the target's advantage on saves,
  and a DC bonus for items.

## Immediate next action

S9b (leveled attack spells with a slot level, as presets), when the product
owner says go.
