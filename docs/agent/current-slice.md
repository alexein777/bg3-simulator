# Current slice

**S11s: save statistics, separate from the attack ones**

**Status:** `verified` (2026-11-29). The commit follows this file.

**Goal:** a run reports its own saving-throw statistics, the failed-save rate
and the mean damage per save, next to the attack-roll ones. Rates with
nothing to count are empty (null), so a turn of only saves can be simulated.

Product owner, 2026-11-29: "Yes, let's keep save statistics as separate. Go
with S11s."

## Design

- **`TurnSimulationMetrics` / `TurnStats`:**
  - new `failed_save_rate`: saves the target failed, out of all its saves;
  - new `mean_damage_per_save`: the damage the target took from saves (after
    halving and defenses), per save;
  - both are `None` when the run made no saves. `hit_rate`, `crit_rate`,
    `miss_rate` and `nat1_rate` become `None` when it made no attack rolls;
  - damage statistics are unchanged, and always present;
  - a run with neither attack rolls nor saves still has no metrics
    (`ReportingValidationError`);
  - `summary` gains two lines and shows "n/a" for an empty rate.
- **Service:** the S11a rule that a plan needs an attack step is removed.
- **API:** `TurnMetricsResponse` gets the rates as `float | null`, and the
  two new fields at the end. `/turns` and the sweep rows both carry them.
- **Frontend: no change in this slice.**
  - Every plan the UI can send has an attack, so its rates are never null,
    and extra response fields are ignored.
  - S11c, which lets the UI plan saves, makes the rates nullable in
    `types.ts`, handles null in the tiles, chart and report, and shows the
    save statistics as their own group.
- Seeded numbers are unchanged; only fields are added.

## Acceptance criteria

1. Reporting:
   - the failed-save rate and mean damage per save, from constructed turns;
   - `None` without saves;
   - attack rates are `None` without attack rolls;
   - turn-by-turn equals the whole run;
   - an error with neither attack rolls nor saves;
   - the summary table.
2. Engine run: the failed-save rate converges on the exact odds (DC 15 vs
   +2 fails 60%).
3. API:
   - a save-only plan now runs on `/turns` and in sweeps, with null attack
     rates and the save statistics;
   - an attack-only plan has null save statistics;
   - an 8d6 Fireball's mean damage per save is about 22.30, and its failed
     rate about 0.60.
4. Earlier seeded totals and the frontend contract still pass. All gates are
   green, and the frontend suite runs to confirm it's untouched.

## Acceptance evidence (2026-11-29)

1. **Reporting** (`tests/scenarios/test_saving_throws.py`,
   `tests/reporting/test_metrics.py`):
   - from constructed turns, one save made (12 halved to 6) and one failed
     (8): `failed_save_rate` 0.5, `mean_damage_per_save` 7.0, and hit and
     miss rates of 0.5 from the attacks only;
   - a run of only saves has every attack rate `None`, the save statistics,
     and the damage statistics;
   - a run without saves has `None` save statistics;
   - summary: 13 lines, with "n/a" for empty rates;
   - with neither attack rolls nor saves, the new error message.
2. **Engine run:** 20,000 seeded turns of 2d6, DC 15 vs +2 give a
   failed-save rate within 0.01 of 0.60, and damage per save within 0.06 of
   the exact 5.5.
3. **API:**
   - a save-only Fireball on `/turns` (50,000 turns): null attack rates,
     failed 0.603, 22.36 per save, which equals the damage per turn;
   - a save-only sweep has identical metrics at AC 5, 20 and 35;
   - an attack-only plan has null save statistics;
   - attack + save reports both;
   - the canned-metrics payload maps the two new fields.
4. **Unchanged:**
   - earlier seeded totals and the frontend contract pass;
   - the frontend isn't touched: vitest 331/331 and `tsc -b` clean.
5. **Gates:** pytest 432 passed, 100% branch coverage; ruff check and
   format; mypy strict.

## Open points (minor)

- The frontend's `TurnMetrics` type still says the attack rates are numbers.
  That's true for every plan the UI can send today. S11c makes them nullable
  when the UI can plan saves.

## Immediate next action

S11c (saves in the UI) when the product owner says go. It may be split into
the save card first, then the statistics display.
