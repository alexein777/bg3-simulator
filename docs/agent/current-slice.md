# Current slice

**S6: Damage vs AC, plus the D7 review follow-ups**

**Status:** `verified` (2026-11-08). Committed straight to `master`:

| Commit | Change |
|---|---|
| `b97305a` | Six ability scores |
| `9d7155b` | Target AC up to 36 |
| `45e6b34` | Seeded custom-plan sweep (API) |
| `f74cb9d` | Damage-vs-AC chart |

A docs commit follows.

## What changed

- **Character:**
  - all six ability scores, each 8–30. Only STR or DEX affect weapon attacks;
    a note in the panel says which one the equipped weapons use;
  - tests pin the off-hand rules: the attack roll gets full proficiency, and
    damage has no modifier, negative included, without Two-Weapon Fighting.
- **Target:** AC from 1 to 36, by stepper or slider. The quick picks are gone.
- **API:** `/sweep/ac` accepts `plan`/`budget_spec`, and limits `ac_values` to
  40 values, each from 1 to 40.
  - D4: each AC gets a fresh `RNG(seed)`, through `scenarios.sweep_ac_seeded`.
  - The notebook's `sweep_ac` is unchanged.
- **Results:** a damage-vs-AC chart after every run.
  - It covers even ACs from 10 to 36, plus the target. The target point is the
    run itself; the other ACs use a tenth of its turns, from 500 to 5,000.
  - It shows the previous run as a dashed line, a readout (tap, drag or
    arrows), a table view, and loading and error states.
  - The sticky right column now scrolls on its own.

## Acceptance evidence (2026-11-08)

1. **Gates:**
   - pytest: 285 tests, 100% branch coverage;
   - ruff, format and mypy (89 files) clean;
   - vitest: 126 tests; `tsc -b` clean;
   - `vite build` OK.
2. **Contract:**
   - The fixture is unchanged: six abilities compile to the same request.
   - The sweep of the fixture at AC 16 gives total 162,088, the same as
     `/turns` (`test_frontend_contract.py`).
3. **Live API** (dev server): a 13-AC × 1,000-turn sweep takes 2.7 s. The curve
   is monotonic, and flat from AC 28, where only natural 20s hit.
4. **Real UI** (headless Chrome screenshots against the running dev servers):
   - At 1280 px, two runs show the previous-run line, and the readout follows
     the arrow keys.
   - At 390 px nothing overflows. The chart, slider and six steppers fit.
   - At 1280×900, the right column scrolls on its own, so the chart is
     reachable.

## Open points

- #17: engine speed. The chart costs about 3 s at Standard precision.
- U2 (#16): there's still no persistence.

## Immediate next action

S7: build comparison. Pin build A, edit B, and compare their damage-vs-AC
curves.
