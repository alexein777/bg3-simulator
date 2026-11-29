# Current slice

**S11c: a custom saving-throw spell and the target's save bonuses (UI)**

**Status:** `verified` (2026-11-29). The commit follows this file.

**Goal:** a spell card can be a custom saving-throw spell (name, dice, damage
type, save ability, half or no damage on a success), cast against your spell
save DC. The Target panel sets the target's six save bonuses. Runs, charts,
comparisons, saved builds and the report include both.

Product owner, 2026-11-29: "let's split it into slices. Start with save card
and bonuses." The save statistics display (S11d) comes next.

## Rules

- **Spell save DC** = 8 + proficiency + spellcasting modifier (bg3.wiki,
  Saving throw). The card shows it; the engine gets the number.
- **The target rolls normally.**
  - In BG3, advantage on saves comes from the target (Magic Resistance,
    Gnome Cunning), not from the caster's card. So save cards have no roll
    mode, and "Roll every attack with" leaves them alone.
  - The target's advantage, disadvantage and Halfling Luck on saves aren't
    in the UI yet (a minor gap; the engine supports them).
- A cast takes a whole action, like any spell. A save has no attack rolls, no
  crits, no Agonising Blast and no Sneak Attack (S11a).
- **Temporary:** a turn of only saving throws can't run yet. Its hit and
  crit rates are empty (null), which the results display handles from S11d.
  Validation says so, and S11d removes the rule.

## Design

- **`spells.ts`:**
  - `SpellSave` holds a save in plain numbers: name, dice, die, damage type,
    ability, and `onSuccess` ('half' or 'none');
  - `CustomSave` is the same, as typed;
  - `customSpellSave` gives a blank name the fallback "Custom save spell".
- **`model.ts`:**
  - a third cast variant, `spellId: 'custom_save'` with `save: CustomSave`,
    and no `rollMode`;
  - switching a card to a save copies its dice, die and damage type
    (Dexterity, half by default); switching back copies them into a custom
    attack; a catalog spell drops them;
  - `updateCustomSave`; `lastRollMode`, `setRollMode` and `setAllRollModes`
    skip saves;
  - `Scenario.saves` (six bonuses, +0 by default), and `updateTargetSave`.
- **`compile.ts`:**
  - `spellSaveDc`;
  - `compileSpellSave` (a `save` step, the target rolling normally);
  - `TurnStepRequest` becomes `AttackStepRequest | SaveStepRequest`;
  - `summarizeSaveStep` (DC, ability, damage, on success);
  - `target_saves` in every request (sweeps copy it), so a change reruns A;
  - `describeSaves` ("saves DEX +3, WIS −1").
- **UI:**
  - the Spell select gets "Custom saving throw spell";
  - a save card has fields for the name, dice, die, damage type, save, and
    what a success does. It reads "DC 15 Dexterity save · 8d6 fire", with
    chips for "Saving throw" and "Half damage on a success";
  - the Target panel gets a "Saving throws" section with six steppers
    (−10 to +30, as the API allows);
  - the spellcasting hint adds the spell save DC;
  - the run line and the report name non-zero save bonuses; the report's
    save cards and spellcasting facts show the DC.
- **Storage:** save casts and target saves round-trip and are validated. Old
  saves load (no saves means +0).
- **Contract:** a new shared fixture (Warlock 5 with Action Surge: Eldritch
  Blast, then an 8d6 fire DEX save at DC 15, against DEX +2) is checked by
  the compile test and posted to the real API. The analytic total is
  11.95 + 22.30 = 34.25. The existing fixtures gain `target_saves` of +0,
  with their totals unchanged.

## Acceptance criteria

1. Model:
   - switching attack ↔ save ↔ catalog;
   - editing a save;
   - adding a spell repeats a save;
   - roll modes skip saves;
   - resources count a save as a spell;
   - target saves.
2. Compile:
   - the DC from the spellcasting ability and level;
   - the exact save step;
   - a blank name falls back;
   - the summary;
   - `target_saves` in run and sweep requests;
   - `describeSaves`.
3. Validation: a turn of only saves is blocked with a clear message; a mixed
   turn runs.
4. Storage: round-trip; rejections; old saves load.
5. UI tests:
   - build a save card, set target bonuses, run, and check the request;
   - the Character panel's DC;
   - roll modes;
   - switching back.
6. Report: the save card and the DC. Contract fixture: pinned total and
   analytic check. Gates are green, and a real Chrome check (desktop and 390
   px).

## Acceptance evidence (2026-11-29)

1. **`model.test.ts`** (7 new tests):
   - Fire Bolt at level 5 becomes a 2d10 fire DEX save with no `rollMode`;
     Eldritch Blast's beams become one roll of 1d10 force;
   - a save turned back into a custom attack or Ray of Frost takes the last
     attack's roll mode (advantage); picking the save again changes nothing;
     a custom attack's dice carry over;
   - edits touch only that save;
   - adding a spell repeats a save as a separate copy;
   - `setRollMode` and `setAllRollModes` skip saves, and `addAttack` copies
     the last attack roll mode past a save;
   - a save takes a whole action;
   - target saves start at +0 and change one at a time.
2. **`compile.test.ts`** (6 new tests):
   - DC 15 (Warlock), 9 (Champion, INT 8, level 4), 11 (WIS 8, level 9);
   - the fixture equality;
   - the exact save step, even with Bless, Spell Sniper, a 19 crit range
     and Agonising Blast on;
   - cost 2 with Extra Attack;
   - the blank-name fallback;
   - summary and title;
   - `target_saves` in requests, and `describeSaves`.
3. **`validate.test.ts`:** a save-only turn is blocked with the message, and
   a mixed turn is valid; bonus range messages (31, −11, 1.5) and the limits.
4. **`storage.test.ts`:**
   - a save cast at the limits round-trips, and a stray roll mode is
     dropped;
   - 7 rejection cases for save casts, 3 for save bonuses;
   - saves from before target saves (whole or partial) read back as +0.
5. **`BuildSimulator.test.tsx`** (3 tests):
   - clicking through the Warlock, Action Surge, + Spell, Custom saving
     throw spell, Fireball 8d6 fire and DEX save +2, then running, sends
     exactly the shared fixture. The card reads "DC 15 Dexterity save · 8d6
     fire" and has no roll mode; the run line names "saves DEX +2";
   - Wisdom, no damage, WIS −1 reach the request; switching to Fire Bolt
     restores the roll mode;
   - a save-only turn disables Run, with the message.

   The Warlock example's spellcasting hint now ends "Spell save DC 15.".
6. **`renderReport.test.ts`:**
   - the save card text;
   - "spell save DC 15" in the facts;
   - the conditions with "saves DEX +2", or "save bonuses +0" for a turn
     with saves.
7. **Contract** (`test_frontend_contract.py`): `warlock-fireball.request.json`
   totals 343,295 (34.33 per turn) against an analytic 34.25, within the 95%
   margin of 0.22. Failed saves 0.600 (0.60 expected), 22.31 per save (22.30
   expected), and the hit rate is still the beams' 0.60. The Rogue (162,088)
   and Warlock (118,723) fixtures gained `target_saves` of +0, with their
   totals unchanged.
8. **Gates:**
   - vitest 363/363 in 18 files; `tsc -b`; `vite build` (main bundle 220.3
     kB, was 214.9);
   - pytest 433 passed. One first-run vitest timeout came from the machine
     being under load; it passed alone and in a full rerun.
9. **Real Chrome, against the user's running servers:**
   - desktop: 34.33 ±0.22, "saves DEX +2" in the run line, the breakdown
     with "Successful save: fire −5.72", and the chart levelling off at about
     23 at high AC, where only Fireball lands;
   - at 390 px the save fields stack, and the six save steppers fit two per
     row;
   - the harness and the Chrome profiles are removed.

## Open points (minor)

- The target's advantage, disadvantage and Halfling Luck on saves aren't in
  the UI (the engine supports them).
- A save card has no DC override (e.g. items that raise the DC).
- The save steppers show "2", not "+2".

## Immediate next action

S11d (save statistics in the results; it lifts the save-only block), when the
product owner says go.
