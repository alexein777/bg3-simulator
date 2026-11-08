# Current slice

**D12 decision, then E1: download a run to the device**

**Status:** `planned`. Waiting on two product decisions (2026-11-08).

U2 (saved builds) was verified and committed as `4f7561c` and `ccb4b75`.

## D12: noise flag

Explained to the product owner on 2026-11-08. The measurements are in the
roadmap under D12. The options offered:

1. **Margin on the numbers.** Show "± x" on the headline DPT, from
   `stddev_damage` and the number of turns. This is exact, needs no backend
   change, and is a small slice. (Recommended.)
2. **"Within noise" on deltas.** This would use the independent-seeds formula.
   That formula overstates the noise 2–20× for shared-seed comparisons
   (D10), so the flag would often be wrong. Not recommended.
3. **Paired margins on deltas.** This needs chunked seeds (D8), which changes
   every seeded number. It's a larger slice.
4. **Nothing.**

## E1: download a run

The goal is to save a run, with its build and statistics, as a file on the
device. The format is open; the options offered:

- **One self-contained HTML report** (recommended):
  - the build, target and settings, the stats, damage by source, the chart
    data at every AC, and A if one is pinned;
  - it opens offline in any browser and prints cleanly to PDF;
  - it embeds the raw data, so the app could reopen it later;
  - no new dependency.
- **PDF.** This needs a library: a client-side PDF writer, or the backend's
  matplotlib. A PDF can't be re-imported.
- **ZIP** of the report, CSVs and the build JSON. This is best for
  spreadsheets and the notebook, but awkward on phones, and needs a zip
  writer.

## Immediate next action

Get the product owner's choices for D12 and the E1 format, then plan E1's
acceptance criteria and build it.
