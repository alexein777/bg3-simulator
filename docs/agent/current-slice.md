# Current slice

**S11b: saving-throw spells as templates**

**Status:** `verified` (2026-11-30). The commit follows this file.

**Goal:** the spell list includes Sacred Flame, Toll the Dead and Fireball.
Each forces a save against the spell save DC and compiles to the same save
step as a custom saving-throw spell (S11c). Fireball takes a slot like
S9b's spells.

Product owner, 2026-11-29: "Let's go with S11b as suggested". Also: "Yes,
they are ranged spells" (Guiding Bolt and Chromatic Orb; this replaces the
earlier inference).

## Rules (bg3.wiki, accessed 2026-11-29)

| Spell | Level | Save | Damage | On a success | Growth |
|---|---|---|---|---|---|
| Sacred Flame | cantrip | DEX | 1d8 radiant | none | +1d8 at character level 5 and 10 |
| Toll the Dead | cantrip | WIS | 1d12 necrotic, or 1d8 if the target is at full health | none | +1 die at 5 and 10 |
| Fireball | 3 | DEX | 8d6 fire | half | +1d6 per slot above 3rd |

- Each costs an action; all have 18 m range. Fireball hits a 4 m radius,
  but only one target is simulated (its card says so).
- **Toll the Dead and the target's health:** a scenario setting, "The
  target is already hurt", on by default. It gives d12s, the wiki's main
  case; off gives d8s.
  - It lives on the target, like "An ally is next to the target", so A and
    B are compared against the same target.
  - The wiki notes BG3 tests "≤ 99% HP"; the setting is the user's call.

## Design

- **`spells.ts`:**
  - `SpellDefinition.save?` ({ability, onSuccess}) makes a spell force a
    save;
  - `fullHealthDie?` is Toll the Dead's d8;
  - `SpellId` = `AttackSpellId | SaveSpellId`, with `isSaveSpellId`;
  - `spellSaveAt(spell, level, choices, {targetHurt})` → `SpellSave`, and
    `spellAttackAt` rejects save spells (and the reverse).
- **`model.ts`:**
  - `CatalogSaveCast` (`spellId: SaveSpellId`, `slot?`, no roll mode) joins
    `SaveCast`;
  - `isSaveCast` covers it, so roll-mode transitions skip it;
  - `setSpell` handles the roll mode across attack and save spells;
    converting a catalog save to a custom save copies the ability and what
    a success does;
  - `Scenario.targetHurt` (default true) and its storage default.
- **`compile.ts`:** `compileSpell` gets the scenario; a catalog save
  resolves with `spellSaveAt` and compiles with `compileSpellSave`.
- **UI:**
  - the Spell select lists the save cantrips and Fireball under their
    levels, with "DEX save" in the label;
  - save cards show the slot (Fireball), the DC summary and chips, and no
    roll mode;
  - the Target panel gets the "already hurt" toggle;
  - the report's chip says "Saving throw" for a catalog save;
  - `RunRecord.targetHurt`, and the report conditions mention it when the
    turn casts Toll the Dead.
- **Engine and API:** unchanged.

## Acceptance criteria

1. The catalog is pinned to the wiki:
   - save ability and outcome per spell;
   - Sacred Flame 1d8/2d8/3d8;
   - Toll the Dead d12 vs d8 at each tier;
   - Fireball 8d6 at slot 3, 11d6 at slot 6.

   Errors: an attack function on a save spell and the reverse.
2. Model:
   - attack ↔ save switching and roll modes;
   - slots for Fireball;
   - `addSpell`;
   - custom conversion copies the save's ability and outcome;
   - the target health toggle.
3. Compile:
   - exact save steps (Fireball DC 15 at slot 5; Toll the Dead d12 or d8 by
     the scenario);
   - attack spells and fixtures unchanged.
4. Storage: round-trip; rejections; old saves load (targetHurt true).
5. UI test: a catalog save card, the slot, the toggle, the request. Report.
   Gates are green, and a real Chrome check.

## Acceptance evidence (2026-11-30)

The work was interrupted by a power cut on 2026-11-29. Every edit was found
on disk, intact; the source type-checked, and the slice resumed where it
stopped (the target-health wording).

1. **`spells.test.ts`:**
   - all 13 spells pinned;
   - the three save rules and Toll the Dead's d8; `SAVE_SPELL_IDS` and
     `isSaveSpellId`;
   - Fireball resolved in full;
   - 7 tier cases: Sacred Flame 1d8/2d8/3d8, Toll the Dead 1d12/1d8/2d12/3d8;
   - Fireball 9d6 at slot 4 and 11d6 at slot 6, and slot 2 rejected;
   - attack and save resolvers reject each other's spells.
2. **`model.test.ts`** (5 tests):
   - a catalog save has no roll mode, and an attack picked after it takes
     the last roll mode;
   - roll-mode transitions skip it;
   - Fireball slots, with repeat and range check;
   - custom copies keep 9d6 DEX half and Toll's 2d12 WIS none;
   - a save takes a whole action;
   - the target starts hurt.
3. **`compile.test.ts`** (4 tests):
   - the exact Fireball step at slot 5 (DC 15, 10d6, half);
   - Toll the Dead 2d12 or 2d8 by the scenario, while Sacred Flame stays
     2d8;
   - the summary and title;
   - `describeTargetHealth` only when Toll is cast;
   - the Warlock and Rogue fixtures are unchanged with a full-health target.
4. **`storage.test.ts`:**
   - catalog saves round-trip without a roll mode (a stray one is dropped),
     and a Fireball slot of 2 is rejected;
   - `targetHurt` defaults to true for older saves, and a non-boolean is
     reported.
5. **UI tests** (2):
   - Fireball at slot 4 reads "DC 15 Dexterity save · 9d6 fire", with no
     roll mode, the option label "Fireball (DEX save, fire, 18 m)", and the
     request's save;
   - Toll the Dead goes from 2d12 to 2d8 when the target toggle is off, and
     the request and the run line ("a target at full health") follow.

   Report test: Fireball and Toll cards with "Saving throw" and the slot
   chip, and "a target at full health" in the conditions.
6. **Gates:**
   - vitest 436/436 in 18 files; `tsc -b`; `vite build` (main bundle 227.3
     kB, was 224.9);
   - pytest 433 passed. The backend and fixtures are unchanged.
7. **Real Chrome, against the user's servers:** Warlock 5 with Action
   Surge, Fireball then Toll the Dead, against DEX +2 and WIS +0:
   - 31.42 ±0.21 per turn against an analytic 31.40;
   - Fireball nets 22.25 (22.30 expected) and Toll the Dead 9.17 (9.10);
   - failed saves 64.8% (the average of 60% and 70%);
   - the run line reads "saves DEX +2 · a hurt target";
   - at 390 px the cards and the toggle fit. The long option text is
     clipped by the browser's closed select;
   - the harness and the Chrome profiles are removed.

## Open points (minor)

- Fireball simulates one target of its 4 m radius.
- BG3 treats "hurt" as at most 99% HP; the toggle is the user's call.

## Immediate next action

S10 (Hex and Hunter's Mark as a "target is cursed" toggle), when the product
owner says go.
