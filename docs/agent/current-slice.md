# Current slice

**L4b: Guide** (second of L4's three parts; L4a is done, see
[`history.md`](../roadmap/history.md) once L4 closes, and the L4 plan)

**Status:** `in_progress` (2026-12-06). The plan and the product owner's
design are in [`docs/slices/L4-public-pages.md`](../slices/L4-public-pages.md),
"Revised plan".

## Done so far (committed, gates green)

- **The worked example's data:**
  - `scripts/showcase.py` also writes `guide` into
    `frontend/src/site/showcase.json`: the Thief Rogue 4 fixture at AC 13,
    the whole `/turns` response;
  - `tests/api/test_showcase.py` reruns it and compares the whole answer.
  - The numbers: 18.55 average, sd 5.87 (so ±0.12), median 19, p90 25,
    max 45, 1.45% whiffed, 74.7% hit, 4.8% crit, at 10,000 turns, seed 42.
  - Analytic check: a hit on 6+ is 75%; whiffs 0.25³ = 1.56%; average
    5.75 + 2 × 2.75 + 0.984 × 7.47 = 18.6.
- **The goblin's AC:** bg3.wiki gives Nrog, Trinzas, Plig and Druk (the
  Shattered Sanctum's goblin warriors) AC 13 on Balanced. Druk has 15 on
  Tactician and Honour.
- **Example links can set the target AC:**
  - `site/examples.ts`: `exampleHref(id, ac?)` and `exampleFromParams`. An
    AC outside 1–36 or not whole is ignored;
  - `App` passes `{ preset, targetAc, key }`; `BuildSimulator` applies the
    build and `{ ...DEFAULT_SCENARIO, targetAc }`;
  - any query on `/simulator` is dropped after opening.
- **Formatters:** `ResultsPanel` exports `formatPercent` and
  `formatTurnDamage`, so the Guide quotes numbers exactly as the results
  show them.

## Next steps

1. `site/pages/GuidePage.tsx` at `/guide`, title "Guide". Sections, each
   with an id, behind a table of contents:
   1. **Set up a build:** the Character panel (level, abilities, class
      features, spellcasting ability, feats) and Equipment (hands,
      enchantment, extra damage on hit). Start from an example; save
      builds.
   2. **Plan your turn:** cards cost an action or a bonus action (the
      green and orange pips). The order is top to bottom; Sneak Attack goes
      on the first eligible hit. Fill turn adds main-hand, then off-hand
      attacks until nothing is left. Normal, Advantage or Disadvantage per
      attack. Action Surge, Blessed, the Mark (Hex or Hunter's Mark,
      already on the target).
   3. **Choose the target:** AC 1–36; an ally next to the target (Sneak
      Attack without advantage); the target already hurt (Toll the Dead
      d12); resistances, vulnerabilities and immunities; saving throw
      bonuses.
   4. **Run:** Quick (1,000), Standard (10,000) or Precise (100,000) turns;
      Advanced: the seed ("The same seed and build always give the same
      result").
   5. **Read the results:**
      - the average ± its 95% margin from dice luck;
      - Typical turn (median), Good turn (1 turn in 10 does at least
        this), Best turn, Whiffed turns (turns with no damage), Hit chance
        and Crit chance (per attack);
      - Saving throws: Failed saves, Damage per save;
      - "Where the damage comes from";
      - the Damage vs AC chart: its stat tabs, your target marked, "Tap or
        drag across the chart to read any AC", "Show as a table".
   6. **Compare builds:** Pin as A, change one thing and run again (the
      difference is shown, A dashed on the chart); Swap with A; Unpin;
      Download report (an HTML file; print to save a PDF).
   7. **Example: a dual-wielding Thief Rogue against a goblin warrior
      (AC 13):**
      - an "Open this example" link, `exampleHref('thief-rogue-4', 13)`;
      - the build: DEX 18, two +1 daggers. Main hand +7 to hit,
        1d4 + 5; off hand 1d4 + 1, no DEX without Two-Weapon Fighting. Fast
        Hands gives a second bonus action, so three attacks. Sneak Attack
        2d6 once, with the ally next to the target;
      - each attack hits on 6+;
      - quote the stored numbers (from showcase.json, not typed in), and
        compare with AC 16's 16.21 from `SHOWCASE`.
   8. **What's modeled, and what isn't.** Not modeled:
      - one target only (Fireball hits one);
      - one turn, so no slots or resources over a fight;
      - no positioning, height, surfaces or Wet;
      - no reactions;
      - advantage sources aren't netted (pick the net roll);
      - crit-immune targets;
      - resistance to non-magical damage only;
      - effects that ignore resistance;
      - Guiding Bolt's follow-up advantage;
      - casting Hex or Hunter's Mark mid-turn.
2. **The guide's tests:**
   - the stated build facts hold for
     `buildRequest(THIEF_ROGUE.build, {...DEFAULT_SCENARIO, targetAc: 13},
     DEFAULT_RUN_SETTINGS)`: it equals the fixture with `target_ac` 13;
     attack bonus 7; damage flats 5 and 1; costs action, bonus, bonus;
     Sneak Attack 2d6 once per turn;
   - the page shows the stored numbers;
   - "Open this example" loads the Rogue at AC 13 (App test).
3. **Navigation:** add Guide (Guide · Simulator · Donate), a "Read the guide"
   button on the Welcome page, and `/guide` in `App`'s pages and its tests.
4. **Chromium check** at 1280 and 390 px, with `/guide` added. The last
   session's script was
   `/tmp/claude-1000/s/741683069532/scratchpad/l4/pages_check.mjs`. Its
   libraries were in `…/scratchpad/l3/libroot`. A reboot clears both; then
   rebuild them as `CLAUDE.md` describes.
5. **Docs:** the L4 plan status, slices README, current-slice. Commit.

## Open

- D18.3 and D18.6 (donation link, feedback channel) stay null in
  `site/config.ts`.
- The Privacy page promises 14-day logs; L5 must enforce that.
