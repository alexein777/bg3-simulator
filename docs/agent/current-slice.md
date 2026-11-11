# Current slice

**S9g: a generic spell attack**

**Status:** `verified` (2026-11-11). The commit follows this file.

**Goal:** a spell cast compiles from a spell attack in plain numbers (dice,
die, damage type, attack rolls, Agonising Blast flag), with no rule keyed on a
spell's id. The cantrips become data in one shape, and their results don't
change.

Asked for by the product owner on 2026-11-11 ("Shouldn't engine logic work
independently and then you could build cantrips and spells on top of existing
logic as predefined presets?", then "proceed with S9g first").

## Design

- **Engine:** no change. It has no spell concept (only `attack_count`, S8).
- **`spells.ts`:**
  - one `SpellDefinition` shape: `base` rolls (dice count, die, attack rolls),
    `perCantripTier` growth (`{dice, attackRolls}`), the `agonisingBlast`
    flag, `rollsName` (e.g. "beams"), and display fields;
  - `spellAttackAt(definition, characterLevel)` gives a `SpellAttack`: plain
    numbers, with no growth or catalog left in it;
  - renamed for S9b's leveled spells: `SpellId`, `SPELLS`, `SPELL_IDS`,
    `DEFAULT_SPELL`, `spellById`.
- **`compile.ts`:**
  - `compileSpellAttack(build, spellAttack, rollMode, index)` is the generic
    step;
  - `compileSpell` only looks up the definition and resolves its level;
  - Agonising Blast reads the data flag, not `id === 'eldritch_blast'`;
  - `attackRollsLabel` reads `rollsName`.
- **Out of scope:**
  - a "Custom spell" option in the UI. The product owner hasn't decided it
    yet; the generic shape is internal for now;
  - slot growth (S9b);
  - cost as a field: every attack spell in scope costs an action.

## Acceptance criteria

1. The catalog is pinned in the new shape, with the same bg3.wiki numbers.
2. Growth is generic: a hand-made definition growing dice and attack rolls
   together resolves correctly.
3. `compileSpellAttack` compiles a hand-made spell attack that isn't in the
   catalog (dice, type, rolls, Agonising Blast on and off).
4. No rule in `src/` checks a spell's id.
5. **No behavior change:** a dump of 864 compiled cases (2 bases × 6
   cantrips × 6 levels × Agonising on and off × 3 Charisma scores × Spell
   Sniper and Bless on and off) is identical before and after. The Warlock
   fixture is unchanged, so its backend total stays 118,723.
6. All gates are green.

## Acceptance evidence (2026-11-11)

1. `spells.test.ts`: the catalog's base rolls, damage types, delivery and
   range; each entry's growth, Agonising Blast flag and `rollsName`; an
   unknown id is rejected ("Unknown spell: …").
2. `spells.test.ts`, "spell growth is generic": `grow` with dice, with
   attack rolls, and with zero steps. A hand-made "Test Lance" (2d6 × 2,
   growing both) resolves to 3d6 × 3 at level 5 and 4d6 × 4 at level 10.
3. `compile.test.ts`: `compileSpellAttack` compiles the Test Lance (radiant,
   2d6, 3 rolls) to the full expected step, including Agonising Blast; with
   the flag off it adds none, and with one roll there's no `attack_count`.
4. Outside tests, spell ids appear only in the `SpellId` type, the catalog,
   `DEFAULT_SPELL` and the Warlock preset (grep).
5. **No behavior change:**
   - a temporary test dumped 864 cases (compiled request, card title, rolls
     label and summary) before and after; the files are byte-identical
     (`cmp`). The dump covers Agonising Blast (24 cases), 2 and 3 beams, 9
     dice pools, and crit thresholds 18–20. The temporary test is deleted;
   - the fixtures are unchanged, so the backend contract (Warlock 118,723)
     holds; `test_frontend_contract.py` passes.
6. **Gates:**
   - vitest 308/308 in 18 files; `tsc -b`; `vite build` (main bundle 212.5
     kB, was 212.4);
   - pytest 379 passed, 100% branch coverage; ruff; mypy strict.
   - No Chrome check: nothing visible changed, and the UI tests for cantrips
     pass.

## Immediate next action

S9b (leveled attack spells with slot growth), when the product owner says go.
D16 is still open: a "Custom spell" option in the UI, and the S11 split.
