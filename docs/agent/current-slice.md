# Current slice

**S8: one action, several attack rolls**

**Status:** `verified` (2026-11-09). The commit follows this file.

**Goal:** a turn step can make several attack rolls for a single cost, as
Eldritch Blast's beams and Scorching Ray's rays do in BG3 (each beam or ray
has its own attack roll, per bg3.wiki). This is the engine and API ground
for spells (S9).

**Product owner decisions (D15, 2026-11-09):**

- S8 is approved.
- A spell's slot level can be chosen and changes its damage, but slots are
  never spent. Tracking slots is for later.
- Spell Sniper lowers the crit threshold of spells. Whether Champion's
  Improved Critical Hit also applies to spells is still open, for S9.
- Attack-roll spells come first, saving-throw spells later.
- Don't one-shot it: S8 alone, tested thoroughly.

## Design

- `TurnStep.attack_count` (default 1; at least 1; more than 1 needs an
  `attack`). The cost is paid once, then `attack` is rolled that many times in
  a row. Each roll is a full attack (d20, damage, defenses) and one entry of
  `TurnResult.attacks`, so hit rates count each roll.
- The step's condition is checked once, before the step.
- Once-per-turn damage goes to the first roll that hits, within the step too.
- Validation counts the cost once.
- The API takes an optional `attack_count` per step (1–20, default 1). The
  frontend type mirrors it. The UI doesn't send it yet, so the fixture and the
  seeded numbers don't change.
- **Correction to the S8 plan:** the UI does *not* regroup weapon attacks into
  one step per Attack action. That would forbid main hand, then off-hand, then
  the Extra Attack, which the UI allows today. Compiling Extra Attack as
  `actions × attacks per action`, with one per weapon attack, is exact. It
  stays exact when a spell costs a whole action (`attacks per action`), as
  S9 will do. Proof: with `m` weapon attacks and `c` casts,
  `m + a·c ≤ a·A ⟺ ⌈m/a⌉ + c ≤ A`.

## Acceptance criteria

1. **Domain:**
   - `attack_count` defaults to 1;
   - it rejects values below 1, and a count above 1 without an attack;
   - existing positional and keyword construction still works.
2. **Engine:**
   - a step with `attack_count=N` pays once and rolls N attacks;
   - it gives exactly the same results as N steps where only the first pays,
     from the same seed;
   - each roll applies defenses;
   - once-per-turn damage is spent by the first hit within the step;
   - a condition is checked once, before the step;
   - an unaffordable conditional multi-roll step is skipped whole;
   - metrics count every roll.
3. **Validation:** a 3-roll step with one action fits a one-action budget.
4. **API:**
   - `attack_count` maps to the domain;
   - 0, 21 and non-integers give 422;
   - an end-to-end seeded run with a 3-roll step equals 3 single steps given
     enough actions;
   - sweeps accept it.
5. **No change:** the seeded regression and the contract test pass
   unchanged; the frontend fixture is unchanged.
6. **Gates:**
   - pytest with 100% branch coverage, ruff, mypy;
   - vitest, `tsc -b` and the build pass after the type mirror.

## Acceptance evidence (2026-11-09)

1. **Domain** (`test_turns.py`, `test_validation.py`):
   - the default is 1;
   - 0 and −1 are rejected, as is a count above 1 without an attack;
   - positional construction still works;
   - `required_budget` counts a 3-roll step once.
2. **Engine** (`test_turn.py`, scripted dice):
   - pays once, and rolls hit, miss, crit, then the bonus action, in order;
   - one action can't cover two steps;
   - Sneak Attack goes to the first hit within the step;
   - a condition is checked once (skipped whole, or all rolls made);
   - an unaffordable conditional step is skipped whole.

   `tests/scenarios/test_multi_roll_steps.py`:
   - 500 seeded turns of 3 beams for 1 action are identical to 3
     single-action steps;
   - metrics count 1,200 rolls;
   - each roll applies resistance;
   - seeded sweeps are equal.
3. **API** (`test_simulations.py`):
   - mapping, with a default of 1;
   - 0, −1, 21, 2.5, "three" and null give 422;
   - end to end, the JSON of 3 rolls for 1 action equals 3 steps;
   - a sweep row equals `/turns`.

   On the live backend, the Rogue's main-hand step with `attack_count: 3`
   equals 3 steps (total 42,293), and 0 gives 422.
4. **No change:** `test_seeded_regression.py`, `test_frontend_contract.py`
   and the fixture are untouched and pass.
5. **Gates:**
   - pytest: 378 tests (+23), 100% branch coverage;
   - ruff check and format; mypy strict, 96 files;
   - vitest 252/252; `tsc -b`; `vite build`.

## Open points (minor)

- The UI doesn't send `attack_count` yet. `summarizeStep`, the cards and the
  report will show it in S9.
- The API caps `attack_count` at 20, a project choice. The most in BG3 at
  level 12 is Scorching Ray from a 6th-level slot: 7 rays.

## Immediate next action

S9, spell attack rolls, when the product owner says go. Still open for S9:
does Improved Critical Hit apply to spells?
