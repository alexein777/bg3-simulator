# Current slice

**E1: download a run as a report**

**Status:** `verified` (2026-11-08). The commits follow this file.

**Goal:** a button saves the latest run as one self-contained HTML file. A
player keeps it to track their tests. It reads like the app and looks like
it.

## Behavior

- **Download report** sits in the Results panel header. It's disabled while a
  run, or its charts, are still loading.
- **The file** is named like
  `bg3-report-thief-rogue-4-vs-champion-fighter-4-ac16-2026-11-08-2140.html`.
  It contains:
  - **Header:** the build name; the conditions (AC, ally, turns, seed); when
    it was generated.
  - **Results:** the headline with its ± margin, the delta against A, and the
    app's six stat cards.
  - **Compared with A**, when A has a run: every statistic for this build, A,
    and the change, colored better or worse.
  - **Damage vs AC:** the app's tabs (DPT, Median, …) switch the chart and its
    table with CSS only, so there's no JavaScript. A is the dashed line. One
    chart is drawn for wide screens and one for phones.
  - **Where the damage comes from.**
  - **The build:**
    - level and proficiency, the six ability scores, class features and
      feats;
    - each hand's weapon (dice, properties, enchantment, extra damage);
    - the turn: Action Surge, Bless, and each attack's card ("+7 to hit ·
      1d4 + 5 piercing", Sneak Attack, crit range, dice modifiers). The cards
      are read back from the request that ran.
  - **A's build**, when A has a run.
  - **About these numbers:** what ± means; seeds repeat runs exactly.
  - **The raw data** for a later "open report" feature: the build, request,
    response and chart, as escaped JSON in
    `<script type="application/json">`.
- **Look:** it embeds the app's own `styles.css`, plus report CSS. Printing
  switches to a light theme, so Print → Save as PDF is legible.
- **Not included:** the previous run, unless it's the pinned A. A's
  comparison is the deliberate one.

## Acceptance criteria

1. **Unit tests:**
   - the file name, including slugs and odd characters;
   - JSON escaping, so a build name containing `</script>` can't break out;
   - the data payload.
2. **Render tests** (string → DOMParser) cover:
   - the header and conditions;
   - the headline and margin;
   - the stats;
   - the comparison table with A;
   - 8 tab blocks, each with 2 SVGs and a table;
   - the build facts and the attack summaries;
   - the embedded data, which must parse back;
   - no executable `<script>`.
3. **The button:** disabled while busy. A click downloads a blob named as
   above (BuildSimulator test with a stubbed `createObjectURL` and anchor
   click). A render failure shows a message.
4. **Gates:** vitest, `tsc -b` and the build are green. The report stays in a
   lazily loaded chunk.
5. **Real Chrome:** a report from a real backend run looks right at 1280 px
   and 390 px, a tab switch works without JavaScript, and the printed PDF is
   legible.

## Planned file areas

- `runs.ts`: the record keeps `allyNextToTarget`.
- `components/ChartSvg.tsx`: the SVG drawing, extracted from `AcChart` and
  shared with the report.
- `report.ts`: the payload, the file name, JSON escaping, and the download.
- `components/RunReport.tsx`: the static document.
- `renderReport.tsx`: `renderToStaticMarkup` plus the inlined CSS. It's
  lazy-loaded.
- `report.css`.
- `ResultsPanel.tsx` and `BuildSimulator.tsx`: the button and handler.
- Label maps exported from `CharacterPanel` and `AttackCard` for reuse.

## Acceptance evidence (2026-11-08)

1. **Unit tests:** `report.test.ts` (14), covering:
   - file names and slugs (accents, slashes, non-Latin, the length cap);
   - `scriptSafeJson`, which round-trips;
   - the payload;
   - a pinned A with no run is left out;
   - the download link, and the blob being freed.
2. **Render tests:** `renderReport.test.ts` (12), covering:
   - standalone output, with only one script (the JSON data);
   - header, results and margin;
   - the comparison, where "whiffed" counts lower as better;
   - 8 tab blocks with 16 unique gradients and 8 tables;
   - both builds' facts and cards;
   - the embedded data, which parses back;
   - a hostile build name adds no elements;
   - a build/request mismatch throws.

   `ChartSvg.test.tsx` (2) also passes.
3. **The button:** `ResultsPanel` (2 tests): disabled while busy, the error
   alert, and no button before a run. `BuildSimulator` (2 tests): a full
   download with A, and a failed save.
4. **Gates:**
   - vitest: 236 tests, 17 files;
   - `tsc -b` is clean;
   - `vite build`: the report is a lazy chunk, `renderReport` (107 kB, 32 kB
     gzip); the main bundle is 202.5 kB (not measured before E1).
5. **Real Chrome** (Windows headless, throwaway profiles, since deleted). A
   live backend run (Rogue pinned as A, then Champion Fighter, Standard)
   produced the report (125 kB). As a file, it looks right at 1280 px and at
   phone width, where the narrow chart is used. With the p90 tab checked in
   the file (it has no JavaScript), the p90 chart, table and pill show. Print to PDF gives 6
   pages; the print styles render a light theme.
6. **Dev server fix:** the dev server reloaded the page on the first download,
   because `react-dom/server` was discovered late. It is now pre-bundled
   (`vite.config.ts`). Verified: a fresh run goes through the whole flow
   with no reload.

## Open points (minor)

- Untested on iOS Safari and Android (Blob downloads and opening a local
  HTML file).
- Printing shows only the selected statistic, not all eight.
- Exporting label maps from the component modules (`CharacterPanel`,
  `AttackCard`, `AcChart`) makes edits to those files full-reload instead of
  hot-update in dev.

## Immediate next action

Choose the next slice with the product owner. The roadmap's next slice is
target resistances.
