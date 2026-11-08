# Current slice

**S7: Build comparison (A vs B)**

**Status:** `planned` (2026-11-08). It waits for the product owner's answers
to D10–D12. P2 is verified and committed (`62b0f4d`..`4df9171`), and P3 is
deferred to the backlog.

**Goal:** pin a build as A, change the editor into B, and every run then
compares B with A under the same target, seed and turns, per AC.

## Gap today

- Each run is compared with the previous run (delta and dashed line), but the
  next run replaces it, so a baseline can't be kept.
- The previous run may have used a different AC, seed or turn count. Its
  delta then mixes conditions: "9.07 at AC 16".
- Nothing tells you whether a difference is real or noise.

## Proposed behavior (recommended options; D10–D12 below)

1. **Pin.** "Pin as A" on the results stores the run's build snapshot, plus
   its run.
2. **Fair comparison (D10, live baseline).** On every run, A is recompiled
   with the current target, ally setting, seed and turns.
   - If A's request equals the cached one, A's result is reused. So tweaking
     B never reruns A.
   - Otherwise A reruns too, so both use identical conditions and the same
     per-AC seeds.
3. **Results:**
   - the headline shows B, with "+2.31 vs A (Champion Fighter 4: 13.90)";
   - a difference within the 95% margin says "could be noise (±0.19)" (D12);
   - the chart shows A as the dashed line;
   - the readout gives "A 13.90 (+2.31)" at each AC;
   - the table gets A and difference columns.
4. **Unpin** returns to today's previous-run comparison. **Swap** loads A
   into the editor and pins the current build as A, so neither build is lost.
5. **Scope (D11):** one pinned build. More curves (the notebook draws up to 5)
   can come later.

Noise margin: 1.96 × √(sd_A²/n_A + sd_B²/n_B). This treats the runs as
independent. Same-seed runs of similar builds are positively correlated, so
the true margin is smaller; the label says "could be", not "is".

## Acceptance criteria

1. Pin, then edit, then run gives a delta and chart overlay against A, and A
   isn't requested again: the test counts fetches.
2. Changing the target, ally setting, seed or turns reruns A with B's settings
   before comparing.
3. Unpin and Swap work, and no build is lost.
4. The noise-margin helper has a unit test. The label switches at the margin.
5. No backend changes. vitest, tsc and build stay green, and screenshots look
   right at 390 px and 1280 px.

## Planned file areas

- `frontend/src/features/build/comparison.ts` (new): the baseline type, the
  request equality check, the difference margin, and the per-AC differences.
- `components/BuildSimulator.tsx`: the baseline state, and running A when its
  request changed.
- `components/ResultsPanel.tsx` and `AcChart.tsx`: generalize the previous-run
  series into a comparison series (A or previous run), with differences in
  the readout and table.
- Tests next to each.

## Open decisions (product owner)

- **D10:** live baseline (A is rerun under B's settings) or a snapshot (A's
  old run, shown as it was)? Recommended: live.
- **D11:** one pinned build, or several? Recommended: one for now.
- **D12:** show the "could be noise" flag? Recommended: yes.

## Immediate next action

Get D10–D12, then build S7.
