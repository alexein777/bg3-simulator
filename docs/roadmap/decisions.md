# Decisions

Product and rule decisions, with the product owner's answers, and the working
agreement. Rules themselves are in
[`docs/rules/mechanics.md`](../rules/mechanics.md); the plan is in
[`roadmap.md`](roadmap.md).

## Decisions and assumptions

- Rule fidelity follows `docs/rules/mechanics.md`, with bg3.wiki as the community source. Approximations are labeled there.
- Seeded results are reproducible per engine version. `tests/scenarios/test_seeded_regression.py` guards this: update it on purpose and explain why in the commit.
- Domain objects are frozen value objects, validated at construction, with tuple-normalized collections and derived values as properties. Randomness enters only through `RandomSource`.
- The application layer validates requests before execution, so client mistakes are 422. Execution failures are 500.
- The metrics helpers were consolidated into `TurnSimulationMetrics.from_result` (R0). The notebook only reads metric attributes and `.summary`, so it's unaffected.

**Decisions with the product owner** (D18 is open; the rest are answered)

- **D19 (decided 2026-12-06): the second accent colour.** The product owner
  wanted a second accent for the charts and asked the agent to decide, on
  design grounds, whether and where. Decided: teal has one job, **the run
  you compare with** (A, or the previous run): its dashed line and legend
  swatch, in the app and the report. Gold stays "your build" (the headline,
  its line, your target) and the interface's accent (buttons, links,
  navigation). Teal goes nowhere else: the simulator already uses green and
  orange for actions and green and red for better and worse.
  - Why not teal for every chart line, with gold only for the target: A
    would then need a third colour, and the grey A line at teal's lightness
    is hard to tell apart (normal-vision ΔE 10–13, below the 15 floor).
  - The shade was checked with a palette validator, not by eye. `#80b9ba`
    read grey (OKLCH chroma 0.059, floor 0.10). Now `#32afb5` on screen and
    `#068fa7` in print: against gold, ΔE 15 / 23 (colour-blind / normal) on
    screen, 18 / 21 in print. Gold itself sits above the validator's
    lightness band; that's deliberate, since it's the focus line.
- **D18 (open, asked 2026-12-06): launching publicly.** The product owner is
  considering a public site at its own domain, free to use, with a donation
  link. The launch track (L1–L6, see the roadmap) needs these answers. The
  agent's recommendation follows each one:
  1. **Name and domain.** "Baldur's Gate" is a Wizards of the Coast
     trademark, and BG3 is Larian Studios' game. Fan sites with BG3 in the
     name are common (bg3.wiki), but a trademarked term in a domain carries
     some risk, a little more once donations are taken. *Recommendation:* any
     name, with the "unofficial fan project" disclaimer on every page (L4).
     This isn't legal advice.
  2. **Hosting.** *Recommendation:* one small fixed-price server (2 vCPU,
     4 GB, for example Hetzner, about €4–8 a month). A fixed price means a
     traffic spike makes the site slow, not the bill high. Not pay-per-use
     serverless: the simulator is CPU-heavy.
  3. **Donations.** Ko-fi, PayPal.me, Buy Me a Coffee or GitHub Sponsors. It's
     a link only: no payment code on the site.
  4. **Open source.** Make the GitHub repository public, and under which
     licence? Optional; it lets players report bugs and send fixes.
  5. **Public limits** (L1). *Recommendation:* keep Precise (100,000 turns),
     with 10,000 turns per chart point and at most 20 chart ACs.
  6. **Feedback channel** (L4): GitHub issues, an email address, or both.

- **D3:** Replace the deliberate "first die only" Halfling Luck rule (`bb36495`) with the BG3 patch 6+ behavior? **Approved and done 2026-11-07** (S3).
- **D4:** Give each AC its own RNG, derived from the request seed? **Done 2026-11-08 (S6), for the API only.** Each AC starts a fresh `RNG(seed)`, so a chart point equals a `/turns` run at that AC. The change applies only to seeded `/sweep/ac` numbers. The notebook's `sweep_ac` is unchanged.
- **D6:** Sneak Attack policy: greedy, applied to the first eligible hit on the rogue's own turn, with no "hold for crit". **Approved and implemented 2026-11-07** (S4).
- **D7:** project choices in the UI build rules (`docs/rules/mechanics.md`). **Confirmed by the product owner on 2026-11-08**, with three additions: track all six ability scores, an off-hand attack drops a negative modifier (kept), and the target AC goes up to 36. The choices:
  - proficient with every weapon;
  - GWM and Sharpshooter "All In" always on when ticked;
  - "an ally is next to the target" on by default;
  - ability scores from 8;
  - an off-hand attack drops a negative modifier too;
  - Duelling allowed together with a versatile weapon's two-handed die.

  Each is isolated in `compile.ts` and covered by a test.
- **D8 (deferred with P3, 2026-11-08):** split a single run across processes? A chunked seed
  changes every seeded API number once (for example the 162,088 contract total
  and the regression values). It doesn't depend on the worker count. The
  notebook is unaffected.
- **D9 (decided 2026-11-08):** the chart uses the run's turns at every AC, up
  to 10,000 per AC. So Precise runs (100,000) chart at 10,000 per AC. The
  product owner asked to cap the chart "if 10k is enough for trustworthy
  metrics". It is: for the Thief Rogue at AC 10 to 28, the 95% margin on mean
  damage at 10,000 turns is ±0.09 to ±0.17, against ±0.3 to ±0.5 at 1,000.
  Hit chance is within about ±0.6 points.
- **D10 (decided 2026-11-08):** in a comparison, the pinned build A is rerun
  under B's target, ally setting, seed and turns, so the comparison is always
  fair. A's run is reused while its request is unchanged.
- **D11 (decided and clarified 2026-11-08):** one pinned build, plus a row of
  small tabs under the chart that switch the plotted statistic: DPT, Median,
  p90, p95, and so on. The big DPT number stays the headline, and DPT is the
  default. A first version made the stat cards clickable; the product owner
  clarified tabs.
- **D12 (decided 2026-11-08: option 1, done):** the headline shows the 95%
  margin of the average (`meanMargin` in `runs.ts`), and nothing flags deltas.
  It started as a "could be noise" flag on
  differences. "Noise" is Monte Carlo sampling error, not a sample-size
  difference. Measured on the Thief Rogue 4 at AC 16 over 200 seeds (true
  mean 16.17 from 2.2M turns; one turn's damage has a standard deviation of
  6.95):
  - one number's 95% margin is 1.96 × sd / √turns: ±0.43 at 1,000 turns,
    ±0.14 at 10,000 and ±0.04 at 100,000. The formula held: 187 and 189 of
    200 runs fell inside it, against 190 expected;
  - a fixed seed makes a run repeatable, but doesn't make it more accurate;
  - A and B share a seed (D10), and that cancels much of the luck when the
    builds roll the same dice. For Halfling Luck (true +0.56) at 1,000 turns,
    a shared seed gave +0.16 to +0.88, never the wrong sign; separate seeds
    gave −0.67 to +1.51, the wrong sign 9 times in 200. For +1 main-hand
    damage, a shared seed is almost exact (+0.56 to +0.65). For a greatsword
    fighter against the rogue, it barely helps (spread 0.34 against 0.37);
  - a blank seed sends no seed, so A and B are then independent;
  - median and p90 move in steps: median 16, 16.5 or 17 and p90 24 or 25,
    even at 10,000 turns.

  So a margin on one number is exact from `stddev_damage` and the turns. A
  margin on a difference isn't, because the shared seed's benefit depends on
  the pair. The independent-seeds formula overstates it by 2–20× for small
  tweaks. An honest paired margin needs chunked seeds, which is D8.
- **D13 (decided 2026-11-08):** a run is saved as one self-contained HTML file.
  The product owner chose it over a PDF or a ZIP: it's user-facing, for a
  player to keep track of tests. Project choices within it:
  - it reuses the app's CSS and components, so it looks like the app;
  - the chart tabs switch with CSS only (no JavaScript);
  - printing switches to a light theme;
  - the raw data is embedded for a later "open report" feature;
  - it includes A when A has a run, but not the previous run.
- **D14 (decided 2026-11-09, R1):** target resistances. The product owner
  asked for a separate, pluggable mechanism applied at the end of damage, per
  damage type (a sword dipped in fire against a target that resists slashing
  and is vulnerable to fire). Within that, these are project choices (see
  `docs/rules/mechanics.md`):
  - each damage type's total is rounded once per damage instance, as
    bg3.wiki's "total damage of a type, rounded down" says. It isn't rounded
    per component, which would lose up to 0.5 per odd component;
  - an attack's own damage is one instance, and Sneak Attack (a rider) is
    another, as BG3's post-hit Sneak Attack reaction is its own damage source;
  - the breakdown keeps what each source rolled, and adds one row per
    defense and type with the change. Splitting a halved total back across
    sources in whole points always shorted small bonuses: a +1 enchantment
    showed 0;
  - every resistance applies to magical and non-magical damage alike;
  - the UI allows one defense per damage type. The engine and API also accept
    overlaps, and resolve them as BG3 does;
  - the UI offers Resistant, Vulnerable and Immune. The product owner
    confirmed keeping Immune on 2026-11-09, after first asking for only the
    other two.
- **D17 (answered 2026-11-11): saving-throw rules for S11a.** bg3.wiki
  (Saving throw, Damage, Damage mechanics; accessed 2026-11-11) doesn't
  settle these. The product owner approved all four proposals ("successful
  save first, then resistance or vulnerability. 1-4 steps as you mentioned"):
  1. **Order:** halve for the save first, then apply resistance,
     vulnerability and immunity.
     - Two halvings give the same result in either order. Only vulnerability
       differs, by at most 1 per hit: 13 halved to 6 and doubled to 12,
       against 13 doubled to 26 and halved to 13.
  2. **Rounding:** a save halves each damage type's total, rounded down, the
     same way resistance does.
  3. Target save bonuses default to +0.
  4. A "Failed save %" statistic is added next to Hit % and Crit %.
- **D16 (answered 2026-11-11): the generic spell shape.** S9g first; then
  "Engine-first approach. So, custom spells are available, and UI that
  supports it. Same for saving throws: you could add custom saving throws to
  a target." That gave S9c (custom spell attacks), and the S11 split: the
  engine first (S11a), then the UI (S11c), then presets (S11b).
- **D15 (answered 2026-11-09): spells.** The
  answers:
  1. yes;
  2. yes: a slot level can be chosen and changes damage, but slots are
     never spent, and tracking them comes later;
  3. Spell Sniper lowers spells' crit threshold, and Improved Critical Hit
     applies to spells too (answered later the same day);
  4. yes.

  The questions were:
  1. Approve S8, the engine change (one action, several attack rolls)?
  2. Per-turn damage assumes a leveled spell's slot is available every turn
     the plan casts it. Tracking slots over a rest is out of scope. Is that
     OK?
  3. Improved Critical Hit (Champion) on spell attacks: its bg3.wiki text
     says "while attacking", with no weapon-only limit (Spell Sniper says
     "with a Spell"). The proposal is to apply it to spells too, labeled as
     inferred.
  4. The first spell slice covers attack-roll spells only, with saving-throw
     spells (S11) after. Is that OK?
- D1 (build on the API work) and D5 (untrack build artifacts) were resolved by the request to refactor the whole codebase.

**Files the agent doesn't change or commit** (the product owner's):

- `notebooks/rogue_vs_fighter.ipynb` (exploratory edits);
- `docs/architecture/project_structure_breakdown.md` (the product owner's file-tree snapshot from 2026-03-12; moved from the docs root on 2026-12-06 at their request, contents unchanged);
- `uv.lock`, unless asked (tracked by the product owner since `2d7a03e`);
- `.claude/` (ignored since `902c2e6`).

**Working agreement (D2, decided 2026-11-07):**

- Commit every verified slice as small, logical commits.
- Commit messages use conventional types in this repo's style, e.g. `feat: Add ...` or `fix: ...`, with the attribution trailer.
- Commit directly to `main` (renamed from `master` on 2026-12-06, when the repository went to GitHub). Use a `feature/<name>` branch only for large features, and merge it into `main` when done. The agent never pushes; the product owner does.
- The repository is `alexein777/bg3-simulator` on GitHub (private as of 2026-12-06), MIT-licensed (`LICENSE`). CI runs there on every push (C1).
- Each commit must pass the test suite on its own.
- If a slice raises a question or ambiguity, don't commit; ask the product owner first.
