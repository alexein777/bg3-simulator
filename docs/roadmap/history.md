# History

What was built, in order, with the evidence each slice was checked against.
The plan ahead is in [`roadmap.md`](roadmap.md); decisions are in
[`decisions.md`](decisions.md).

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
31. **Docs restructure (2026-12-06, `master`).** No Markdown file in the docs
    root: `docs/architecture/`, `docs/rules/`, and `docs/roadmap/` (roadmap,
    history, decisions); `docs/slices/` holds a plan per slice. The roadmap
    now includes the public launch track (L1–L6) and the open launch
    decisions (D18).
32. **C1 CI (2026-12-06, `master`).** `.github/workflows/ci.yml`:
    - backend from `uv.lock`: ruff, format check, strict mypy, pytest with
      the coverage gate;
    - frontend: `npm ci`, type check, tests, build.

    Every step was run locally from the lockfile and a clean copy. The first
    GitHub run comes with the product owner's push.
33. **L1 Request limits (2026-12-06, `main`).** The simulation routes are
    guarded:
    - request caps (100,000 turns a run, 10,000 per chart AC, 20 ACs) as 422s
      that name the limit;
    - a per-client rate limit (60 a minute, `Retry-After`, believing
      `X-Forwarded-For` only from trusted proxies) as a 429;
    - a cap on simultaneous simulations, with a 503 "busy" after a 10 s wait;
    - a sweep pool that replaces itself after a worker crash (one 503, then
      working again).

    All are environment variables. The app shows the API's messages instead
    of "API request failed (503)".

    Real server: over the cap gave 422; request 5 at 4 a minute gave 429
    with `Retry-After: 59`; a killed worker gave one 503, then a 200 on new
    workers. Tests: 478 backend (100% coverage), 451 frontend. Fixes known
    issues #11 and #18.
34. **L2 Cost per click (2026-12-06, `main`).**
    - `scripts/measure_click.py` times a click (run plus chart) against a
      live API. On two pinned CPUs, a first Standard click takes 0.9–2.4 s
      and a Precise one 2.0–4.0 s, so charts stay at 10,000 turns per AC
      (D9).
    - A per-route LRU cache of answers to seeded requests
      (`BG3SIM_CACHE_ENTRIES`, default 256) makes a repeated click 0.00–0.01
      s. A cache hit skips the simulation slot; it still counts toward the
      rate limit.
    - Unseeded requests and failures are never cached. Cached answers are
      byte-identical to fresh ones (tested).
35. **L3 Packaging and CI (2026-12-06, `main`).**
    - `deploy/`: an API image (uv from the lockfile, non-root, one uvicorn
      process, 878 MB because of scipy, pandas and matplotlib) and a site
      image (the built app in Caddy, 83 MB). Compose runs both. Caddy
      provides automatic HTTPS, security headers (a self-only CSP), cache
      headers, an access log, and HTTP/3.
    - `scripts/smoke_test.py` checks a running site, including the Rogue
      example's pinned 162,088. CI gained a packaging job that builds the
      images and runs it.
    - **Verified locally:**
      - the smoke test passes over HTTP, and over HTTPS against Caddy's
        local CA, with HTTP redirected;
      - in headless Chromium: a run, the chart and the report download,
        with no console errors or CSP violations, and every request to the
        site's own origin;
      - settings reach the container; a forged `X-Forwarded-For` can't
        escape the rate limit.
    - **Found:** IPv6 visitors may arrive as the Docker gateway, so the
      AAAA record waits for a check on the server (runbook, L5).

36. **L4 Public pages (2026-12-06, `main`).** Three parts:
    - **L4a site shell** (`8bb369b`, `2d69e41`, `95933e6`): routes without a
      router dependency, header and footer (disclaimer, bg3.wiki credit),
      Welcome with a carousel of real example results, Donate, Privacy, not
      found, and example links (`/simulator?example=…&ac=…`).
    - **L4b Guide** (`bff24e5`): how to build a turn, read every statistic
      and the chart, compare builds, what isn't modeled, and a worked example
      (Thief Rogue 4 vs a goblin warrior, AC 13) quoting the stored run.
    - **L4c polish** (`7d3870a`, `ebc39ab`, `460f358`): link previews
      (title, description, Open Graph, icons, a 1200×630 picture; absolute
      tags once `SITE_URL` is set), the version in the footer and the
      report, the report's disclaimer and credit, and the second accent
      (D19: teal for the run you compare with).
    - **Verified:** frontend and backend gates; a build-output test of the
      page's tags; `tests/site` checks the icons and picture; headless
      Chromium at 1280 and 390 px on the compose site, with no console
      errors; the smoke test checks the icons are served as images.
    - **Open for L5:** the name, domain and `SITE_URL` (D18.1), the donation
      link and feedback channel (D18.3, D18.6), and 14-day log retention.

37. **L5a and S12 (2026-12-07, `main`).**
    - **D18 answered:** `bg3simulator.com` (bought), Hetzner Cloud,
      PayPal, the public MIT repository, the recommended limits, and GitHub
      issues plus email for feedback.
    - **L5a site links** (`f90d825`): the Donate button opens PayPal; every
      footer offers GitHub issues or email, and links the source code;
      privacy questions go to email.
    - **S12 bonuses from gear and effects** (`50575cf`): an "Other bonuses"
      panel for weapon attacks and for spells: an attack roll bonus and
      die, extra damage on a hit (dice or flat), and a spell save DC bonus,
      e.g. Arcane Acuity. Extra damage can be flat everywhere. The pytest
      `-q` default is gone (`2db5b44`).
    - **S12 follow-up** (`71b2469`), at the product owner's request: each
      bonus is a named row of typed dice (d4 to d20) plus a flat amount, at
      most 10 rows per list; each attack card lists its bonuses in small
      print. `CLAUDE.md` no longer lists D18 as open (`01d7a0c`).
    - **Verified:** frontend typecheck, 535 tests and the build; headless
      Chromium at 1280 and 390 px on the compose site (a Warlock with +2 to
      hit and 2 radiant per beam: 2.78 per turn from the bonus, against 2.8
      expected); the smoke test. The follow-up: 547 tests, and Staff of
      Fire 2d6 per beam at 11.23 per turn, against 11.2 expected.
38. **L1b Work caps (2026-12-07, `main`).** Before the server, at the
    product owner's request.
    - **Turn cost** (`c126297`): the API estimates what a turn costs to
      simulate from its attack rolls, parts and dice, weighted by measured
      times, and refuses a turn over 500 µs (`BG3SIM_MAX_TURN_COST`) with a
      422 saying how far over it is and what to remove. Real heavy builds
      estimate about 200–265; the examples 16–31.
    - **Body size** (`c126297`): over 128 KB (`BG3SIM_MAX_BODY_BYTES`), a
      413 before parsing. The app's largest request is 48 KB.
    - **New extra damage rows start at 0 dice** (`987f396`).
    - **Verified:** 523 backend tests at 100% coverage, 548 frontend tests,
      and the message in headless Chromium on the compose site.
39. **The first deploy, and the first feedback (2026-12-07, `main`).**
    - **L5's first deploy:** the site went live at
      `https://bg3simulator.com`, run step by step by the product owner on
      a Hetzner server. The runbook now has the real steps
      (`d3d35e0`, `08950fd`). The product owner posted on r/BG3Builds the
      same day.
    - **Crits down to 10–20** (`549a52b`), from the first Reddit comment:
      the UI offered only 20, 19 and 18. BG3's crit-range effects stack
      with no stated floor; 10 is the product owner's choice.
    - **Verified:** 554 frontend tests, the type check and the build.

## Fixed issues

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

Fixed in L1: #11, the API allowed 2M turns per run (now capped, by environment variable), and #18, a dead sweep worker broke every later sweep (the pool now replaces itself).

Fixed in U2: #16, UI state was lost on reload.

Fixed in S3: #4, Halfling Luck rerolled only the first d20. It now matches BG3 patch 6+, checked against the bg3.wiki probability table.

Fixed 2026-11-07: #14, VS Code formatted on save with Black, so `ruff format` never ran in the editor. Black's `--skip-string-normalization` meant quotes were kept, not flipped. The Black extension was removed, and the Ruff extension is now the formatter: in user settings, and pinned for this repo by `.vscode/settings.json`.
