# Current slice

**R1: target resistances, vulnerabilities and immunities**

**Status:** `verified` (2026-11-09). The commits follow this file.

**Goal:** the target can resist, be vulnerable to, or be immune to damage
types, and every run, chart, comparison and report uses it.

## Rules (see `docs/mechanics.md`; decision D14 in the roadmap)

- **BG3-confirmed (bg3.wiki Resistance, Damage types):**
  - resistance halves the total damage of that type, rounded down;
    vulnerability doubles it; immunity makes it 0;
  - each damage type is handled separately;
  - resistance and vulnerability to the same type cancel out;
  - immunity beats both;
  - several sources of one property don't stack.
- **BG3-documented (bg3.wiki Damage mechanics):** Sneak Attack used as the
  post-hit reaction is its own damage source.
- **Project rules:**
  - each type's total is rounded once per damage instance, not per
    component;
  - an attack's own damage is one instance, and each once-per-turn rider
    (Sneak Attack) is another;
  - the breakdown keeps what each source rolled, plus one `condition` row per
    defense and type with the change (e.g. "Resistance: piercing −8.80");
  - every resistance applies to magical and non-magical damage alike;
  - the UI allows one defense per damage type.

## Design

- **Data:** `DamageDefenses` (`domain/defenses.py`).
- **Mechanism:** `engine/defenses.py`, pure and RNG-free.
  - `damage_taken` resolves precedence;
  - `taken_amount` scales;
  - `apply_defenses` handles one instance;
  - `defend_attack` splits an attack into instances.
- **Plug point:** a single `if defenses:` in `resolve_attack`. It's an
  optional `defenses=` through the turn, the simulation, both sweeps, the
  service DTOs and the API's `target_defenses`.
- **UI:**
  - `Scenario.defenses` rows are edited in the Target panel;
  - `compileDefenses` lists types in a fixed order, so reordering rows
    doesn't rerun A;
  - `describeDefenses` labels the run line and the report;
  - `DamageBreakdown` lists defense rows last, with a sign and a red or green
    bar.

## Acceptance evidence (2026-11-09)

1. **Engine units:**
   - `tests/engine/test_defenses.py` (19) covers:
     - the precedence table;
     - one floor per type total;
     - the product owner's example (slashing 8 → 4, fire 3 → 6);
     - a rider as its own instance;
     - a 729-case property check against the per-type rule;
     - returning the same object when nothing changes.
   - `tests/domain/test_defenses.py` (7).
2. **Pass-through:** `tests/scenarios/test_target_defenses.py` (5) covers:
   - same dice and rolls with any defense; vulnerability doubles every seeded
     turn exactly; immunity zeroes it;
   - an immune target still spends Sneak Attack;
   - `iter_turns`, and both sweeps through an executor.

   A real process pool is covered in `test_sweep.py`, and the service in
   `test_simulation_service.py`.
3. **API:**
   - the contract test on the Rogue fixture gives exact totals: none 162,088;
     resistant 74,137; vulnerable 324,176; immune 0; resistant plus
     vulnerable 162,088; immune to other types 162,088;
   - hit, crit, miss and nat-1 rates are unchanged, and the breakdown adds up
     to the mean;
   - the sweep at AC 16 equals the run;
   - repeated, unknown, `untyped` (invalid_input) or misnamed lists give 422.
4. **Seeded regression unchanged:** a HEAD worktree and this tree gave the
   same no-defense total (48,514 at 3,000 turns).
5. **UI tests:**
   - model transitions (add, change, swap, remove; full and out of range);
   - `compileDefenses` order; `describeDefenses`;
   - storage: round trip, old saves get `[]`, and 4 rejection cases;
   - breakdown order, sign, classes and bar widths;
   - report conditions;
   - BuildSimulator flow: add rows, a used type isn't offered, the run and
     A's rerun and the sweep all send the defenses, the run line, remove.
6. **Gates:**
   - pytest: 355 tests, 100% branch coverage;
   - ruff check and format; mypy strict, 95 files;
   - vitest 252/252; `tsc -b`; `vite build` (main 206.0 kB, report chunk
     107.3 kB).
7. **Real Chrome against the live backend:**
   - setup: Champion Fighter with a +1d4 fire greataxe, against a target
     resistant to slashing and vulnerable to fire, with the Rogue pinned as A;
   - result 10.21: rolled 13.09, +2.54 from fire vulnerability, −5.43 from
     slashing resistance. A (piercing) is unaffected at 16.21;
   - checked at 1280 px, and at 390 px in an iframe. Windows headless won't
     go below about 490 px wide.

## Open points (minor)

- With resistances, a turn took about 19% longer in one noisy measurement.
  Without them, the cost is one truthiness check per attack, too small to
  measure on this loaded machine.
- The "vs previous run" delta doesn't say when the previous run had
  different resistances (nor a different ally setting). That's pre-existing
  for the ally setting.
- BG3's non-magical-only resistances and resistance-ignoring effects
  (Hellfire) aren't modeled.
- The frontend suite takes about 2.5 min here. Under extra CPU load (a
  parallel pytest, or stray headless Chrome) single tests time out at 20 s.
  A quiet rerun passes.

## Follow-up from product owner feedback (2026-11-09)

- The add control was a small text link the product owner didn't notice. It
  is now a dashed **+ Add damage type** button, like the attack buttons.
- A row offers only its own damage type and the types no other row has.
  This already held, and the test now checks both directions (12 options
  for the second row).
- The "none" in "Immune (none)" read as "no defense". The labels are now
  Resistant, Vulnerable and Immune. The hint says "no damage" and "double
  damage".
- **Open question:** the product owner asked for only Resistant and
  Vulnerable. Immunity is a real BG3 property, distinct from the default
  (e.g. immune to poison). Keep Immune in the UI, or remove it? It stays
  until answered. The engine and API support it either way.

## Immediate next action

Get the answer on Immune. Then the product owner picks the next slice from the
backlog.
