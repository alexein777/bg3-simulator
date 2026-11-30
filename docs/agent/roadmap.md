# Roadmap

Last updated 2026-11-11: P1, P2, S7, U2, D12 (margin), E1 (report), R1
(target resistances), S8 (several attack rolls), S9a (cantrips), S9g (a
generic spell attack), S9c (custom spell attacks), S11a (saving throws in
the engine), S11s (save statistics), S11c (custom save spells and target
save bonuses in the UI), S11d (save statistics in the results), S9b
(leveled attack spells with slots), S11b (save spells as templates) and S10
(Hex and Hunter's Mark) done, P3 deferred. Read alongside
`docs/agent/current-slice.md`, `docs/architecture.md`, and `docs/mechanics.md`.

## Goal

A personal, BG3-faithful **DPR and probability analyzer for builds**. You
define a turn plan, simulate it against target ACs, and compare builds in a
notebook and a small web UI.

Evidence for this goal: the `pyproject.toml` description, the notebook (Thief
Rogue vs Champion Fighter at level 4), and the UI. Full combat simulation (HP,
positioning, encounters) is **not** a stated goal. Don't drift into it without
the product owner's approval.

## Completed milestones

1. (Feb–Mar 2026) Seeded RNG, dice, and dice pools, with label parsing.
2. (Feb–Mar 2026) d20 tests with advantage/disadvantage and Halfling Luck, and attack resolution.
3. (Feb–Mar 2026) Damage components with attribution, crit dice doubling, and dice modifiers (GWF, Savage Attacker).
4. (Feb–Mar 2026) Turn plans, the action economy, plan validation, and conditional steps.
5. (Feb–Mar 2026) Monte Carlo simulation, metrics, aggregates, plots, and AC sweeps.
6. (Feb–Mar 2026) Application service, FastAPI, error taxonomy, and CORS.
7. (Feb–Mar 2026) React UI: the TurnPlan builder form (`67c02aa`).
8. **R0 clean baseline (2026-11-07, branch `feature/clean-baseline`).** This also completed the former slices S1 and S2:
   - custom-plan simulation works end to end, and every user error is a 422;
   - lint, format, and mypy-strict checks pass;
   - 100% branch coverage;
   - seeded outputs are identical to before;
   - the frontend form is split into components, with tests;
   - build artifacts are untracked.
9. **S3 Halfling Luck fidelity (2026-11-07, branch `feature/halfling-luck`).** Every d20 showing a natural 1 is rerolled once, matching BG3 patch 6+.

   R0 and S3 were fast-forward merged into `master` on 2026-11-07.
10. **S4 once-per-turn damage riders (2026-11-07, `master`).** `AttackProfile.once_per_turn_damage` (for example Sneak Attack) applies to the first eligible hit each turn.
11. **U1 build-based UI redesign (2026-11-08, branch `feature/ux-redesign`, merged).** This also completed S5. Users describe a BG3 character (level, scores, features, feats, weapons) and its turn, and a pure TS build model compiles that into the plan.
    - The API accepts Sneak Attack riders and named damage-dice modifiers (GWF, Savage Attacker), and returns per-source damage.
    - Results show a headline DPR, the change since the previous run, and a breakdown.
    - A shared JSON fixture pins the frontend–backend contract.
12. **S6 damage vs AC, and the D7 review (2026-11-08, `master`).**
    - `/sweep/ac` takes custom plans, with one `RNG(seed)` per AC (D4).
    - Every run charts damage per turn from AC 10 to 36, with the previous run
      overlaid.
    - The build has all six ability scores, and the target AC goes up to 36.
    - The off-hand rules are pinned by tests.
13. **P1 parallel AC sweep (2026-11-08, `master`).** `/sweep/ac` simulates its
    ACs in a process pool owned by the app (`BG3SIM_WORKERS`, by default one per
    CPU). The rows are identical to the serial sweep. The chart's sweep at
    1,000 turns per AC went from about 2 s to about 1.2 s; at 10,000 per AC,
    from 21–30 s to 11–12 s.
14. **P2 engine hot path (2026-11-08, `master`).** Seeded outputs are unchanged.
    - API runs fold their turns into `TurnStats` instead of keeping every
      `TurnResult`.
    - The plan is checked once per run, and the per-roll overhead is cut.
    - `/turns` is 2.0x faster; the 13-AC × 10,000 sweep goes from 9–11 s to
      6–9 s.
    - The chart uses the run's turns at every AC, up to 10,000 (D9).
15. **S7 build comparison (2026-11-08, `master`).**
    - Pin a run's build as A. Each later run compares B with A under the same
      target, ally setting, seed and turns (D10). A reruns only when its
      compiled request changes.
    - Swap with A, and Unpin.
    - Tabs under the chart (DPT, Median, p90, p95, Max, Hit %, Crit %,
      Whiffed %) switch the plotted statistic, with A's curve alongside. DPT
      stays the default and the headline.
16. **U2 saved builds (2026-11-08, `master`).** Fixes #16.
    - The build, target, run settings and pinned A survive reloads (versioned
      `localStorage`; every value validated; unreadable data kept aside with
      a notice).
    - Save, load and delete named builds.
17. **D12 margin of error (2026-11-08, `master`).** The headline shows the
    average's 95% margin, 1.96 × sd / √turns, e.g. "16.21 ±0.14".
18. **E1 run report (2026-11-08, `master`).** **Download report** saves the
    latest run, with A if A has a run, as one standalone HTML file (D13).
19. **R1 target resistances (2026-11-09, `master`).** The target can be
    resistant, vulnerable or immune to each damage type (D14).
    - The engine applies this as a separate, pure last step
      (`engine/defenses.py`), plugged in at one point in `resolve_attack`.
    - The API takes `target_defenses`.
    - The Target panel edits it, and runs, charts, A's reruns, saved state and
      reports all use it.
    - Seeded results without defenses are unchanged.
20. **S8 several attack rolls for one cost (2026-11-09, `master`).**
    `TurnStep.attack_count`, and `attack_count` per step in the API: one cost,
    then that many attack rolls (Eldritch Blast beams, Scorching Ray rays).
    Seeded results are unchanged, and the UI doesn't use it until S9.
21. **S9a cantrips (2026-11-09, `master`).** Attack-roll cantrips in the turn:
    Fire Bolt, Ray of Frost, Bone Chill, Shocking Grasp, Thorn Whip, and
    Eldritch Blast with its beams.
    - A spellcasting ability, Agonising Blast and Spell Sniper.
    - Improved Critical Hit applies to spells (D15).
    - An "Actions" meter.
    - The Agonising Warlock 5 example, with a shared fixture pinned by the
      API.
22. **S9g a generic spell attack (2026-11-11, `master`).** Every spell is
    data in one shape: base rolls, growth per cantrip tier, an Agonising Blast
    flag. A cast resolves into a `SpellAttack` in plain numbers, and
    `compileSpellAttack` compiles it with no rule keyed on a spell's id. Asked
    for by the product owner ("build cantrips and spells on top of existing
    logic as predefined presets"). No behavior change: 864 compiled cases are
    byte-identical before and after.
23. **S9c custom spell attacks (2026-11-11, `master`).** A spell card can be
    "Custom spell attack": name, damage dice, die, damage type and attack
    rolls, rolled exactly as typed (D16). It starts as a copy of the card's
    spell. It's saved with the build and shown in the report.
24. **S11a saving throws in the engine and API (2026-11-11, `master`).** A
    turn step can force a save (`SaveProfile`: DC, ability, damage, half or
    none on a success). The target has a save bonus per ability
    (`target_saves`). Halve first, then defenses (D17). There are no crits
    and no riders on saves. Damage statistics include saves; the rates stay
    about attack rolls. Checked against exact odds (2d6: 11/2) and a live
    run (8d6 Fireball: 22.33 against 22.30).
25. **S11s save statistics (2026-11-29, `master`).** The new
    `failed_save_rate` and `mean_damage_per_save` sit apart from the attack
    rates, which are now null when a run made no attack rolls. A plan of
    only saves runs, which lifts the S11a rule. API only; the UI shows them
    with S11d.
26. **S11c custom save spells and target save bonuses (2026-11-29,
    `master`).** A spell card can be a custom saving-throw spell (dice,
    type, save ability, half or none) against the spell save DC; the Target
    panel sets six save bonuses. A shared fixture (Warlock + Fireball vs DEX
    +2) is posted to the real API: 34.33 against an analytic 34.25. For now,
    a turn of only saves is blocked until S11d.
27. **S11d save statistics in the results (2026-11-29, `master`).** A
    "Saving throws" tile group (failed saves, damage per save), in the app
    and the report, and save rows in the comparison with A. Empty attack
    rates show "–" and their chart tabs are disabled. Turns of only saves
    run. Saves get no chart tab, because they don't depend on AC.
28. **S9b leveled attack spells (2026-11-29, `master`).** Guiding Bolt,
    Chromatic Orb (with its damage types), Inflict Wounds and Scorching Ray
    as catalog templates, with a slot picker from the spell's level to 6.
    There is a non-blocking full-caster hint, and slots aren't spent (D15).
    No engine or compile change. Chrome: 32.65 per turn against an analytic
    32.83.
29. **S11b save spells as templates (2026-11-30, `master`).** Sacred Flame,
    Toll the Dead and Fireball (with a slot) in the spell list, compiled to
    the custom save spell's step. A Target toggle, "The target is already
    hurt" (on by default), sets Toll the Dead's d12 or d8. Chrome: 31.42 per
    turn against an analytic 31.40. Guiding Bolt and Chromatic Orb are
    confirmed ranged (product owner).
30. **S10 Hex and Hunter's Mark (2026-11-30, `master`).** "Mark on the
    target" in the turn: Hex adds 1d6 necrotic to every attack-roll hit
    (weapon and spell, per beam); Hunter's Mark adds 1d6 of the weapon's
    type to weapon hits. It's assumed cast earlier, one at a time. Neither is
    ranged-only (bg3.wiki). Chrome: Warlock with Hex 16.45 against an
    analytic 16.50.

## Uncommitted work (product owner's)

- `notebooks/rogue_vs_fighter.ipynb` has exploratory edits. Don't touch them.
- `.claude/agents/architect.md` and `docs/project_structure_breakdown.md` are untracked. Don't touch them.
- The earlier uncommitted API work (custom `plan`/`budget_spec` on `/turns`) was committed as part of R0.

## Known issues

| # | Severity | Issue | Where | Slice |
|---|---|---|---|---|
| 11 | Minor | The API allows 2M iterations: about 16 MB since P2, but minutes of CPU. | `api/schemas/simulation.py` | backlog |
| 13 | Minor | `numpy`, `pandas`, `scipy`, and `typer` are declared dependencies but `src` never imports them. Removing them needs approval. | `pyproject.toml` | backlog |
| 15 | Minor | The engine doesn't clamp negative damage: a component's flat bonus can push it below 0. The UI avoids this with a minimum ability score of 8. | `engine/damage.py` | backlog |
| 17 | Minor | After P2, a 3-attack turn takes about 65–100 µs and about 148 Python calls; the same dice as bare ints take 11 µs. The rest is spread out: result objects, the action budget, and `random.randrange` (about 15%). A Standard chart takes 5–7 s on this laptop. | `engine/` | backlog |
| 18 | Minor | If a sweep worker process dies (for example out of memory), every later sweep fails with a 500 until the server restarts. The pool isn't replaced. | `api/app.py` | backlog |

Fixed in R0, each with a regression test:

- #1 flat-only damage crashed;
- #2 and #3 user errors returned 500;
- #5 sweeps consumed a generator twice;
- #7 noisy static checks;
- #8 tracked build artifacts;
- #9 silent `pay` fallback;
- #10 broken console script (removed);
- #12 typing slips;
- damage-type plot labels;
- a test that never ran because of a `tet_` typo.

Fixed in S6: #6, for the API. Each AC now has its own `RNG(seed)` (`sweep_ac_seeded`). The notebook's `sweep_ac` keeps its shared stream on purpose.

Fixed in U2: #16, UI state was lost on reload.

Fixed in S3: #4, Halfling Luck rerolled only the first d20. It now matches BG3 patch 6+, checked against the bg3.wiki probability table.

Fixed 2026-11-07: #14, VS Code formatted on save with Black, so `ruff format` never ran in the editor. Black's `--skip-string-normalization` meant quotes were kept, not flipped. The Black extension was removed, and the Ruff extension is now the formatter: in user settings, and pinned for this repo by `.vscode/settings.json`.

## Ordered slices

Spells, planned 2026-11-09 at the product owner's request ("enable spell
related attacks, not only attacks with weapons"). One slice at a time, each
tested thoroughly ("do not one-shot everything"). Engine first, presets after
(product owner, 2026-11-11, D16): generic mechanisms and the UI to use them
directly come before catalog entries built on them.

The spell plan (S8–S11) is complete. The next slice is the product owner's
pick: the backlog below, or casting Hex or Hunter's Mark this turn.

**Backlog (unordered):**

- thrown weapons, and separate melee and ranged weapon sets
- the target's advantage, disadvantage and Halfling Luck on saves in the UI
  (the engine supports them), and a spell save DC bonus for items (S11c)
- advantage/disadvantage sources that cancel out
- crit-immune targets
- an iteration cap (#11). Streaming metrics were done in P2.
- **P3: split one run across processes** (deferred 2026-11-08, needs D8).
  - Seeds per fixed-size chunk, with `TurnStats` merged across chunks.
  - On this laptop it would only take a Precise result from 11.5 s to about
    6 s. The chart is already parallel, and its 13 ACs fill the 12-worker
    pool.
  - It would change every seeded API number, and the API would no longer
    match the notebook for the same seed.
  - Revisit if build comparison needs Precise-level margins (about ±0.04
    damage per turn), or on a machine with many fast cores.
- a CLI
- pruning unused dependencies (#13)
- open a saved report in the app, from its embedded data (E1 follow-up)

## Decisions and assumptions

- Rule fidelity follows `docs/mechanics.md`, with bg3.wiki as the community source. Approximations are labeled there.
- Seeded results are reproducible per engine version. `tests/scenarios/test_seeded_regression.py` guards this: update it on purpose and explain why in the commit.
- Domain objects are frozen value objects, validated at construction, with tuple-normalized collections and derived values as properties. Randomness enters only through `RandomSource`.
- The application layer validates requests before execution, so client mistakes are 422. Execution failures are 500.
- The metrics helpers were consolidated into `TurnSimulationMetrics.from_result` (R0). The notebook only reads metric attributes and `.summary`, so it's unaffected.

**Open decisions for the product owner**

- **D3:** Replace the deliberate "first die only" Halfling Luck rule (`bb36495`) with the BG3 patch 6+ behavior? **Approved and done 2026-11-07** (S3).
- **D4:** Give each AC its own RNG, derived from the request seed? **Done 2026-11-08 (S6), for the API only.** Each AC starts a fresh `RNG(seed)`, so a chart point equals a `/turns` run at that AC. The change applies only to seeded `/sweep/ac` numbers. The notebook's `sweep_ac` is unchanged.
- **D6:** Sneak Attack policy: greedy, applied to the first eligible hit on the rogue's own turn, with no "hold for crit". **Approved and implemented 2026-11-07** (S4).
- **D7:** project choices in the UI build rules (`docs/mechanics.md`). **Confirmed by the product owner on 2026-11-08**, with three additions: track all six ability scores, an off-hand attack drops a negative modifier (kept), and the target AC goes up to 36. The choices:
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
  `docs/mechanics.md`):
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

**Working agreement (D2, decided 2026-11-07):**

- Commit every verified slice as small, logical commits.
- Commit messages use conventional types in this repo's style, e.g. `feat: Add ...` or `fix: ...`, with the attribution trailer.
- Commit directly to `master`. Use a `feature/<name>` branch only for large features, and merge it into `master` when done. Never push.
- Each commit must pass the test suite on its own.
- If a slice raises a question or ambiguity, don't commit; ask the product owner first.
