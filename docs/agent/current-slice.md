# Current slice

**S9c: a custom spell attack in the UI**

**Status:** `verified` (2026-11-11). The commit follows this file.

**Goal:** a spell card can be a custom spell attack: the user types its name,
damage dice, damage type and number of attack rolls, and the run uses exactly
those numbers.

Product owner, 2026-11-11 (D16): "Engine-first approach. So, custom spells
are available, and UI that supports it." Saving throws come next, engine
first (S11a).

## Design

- **Model:** a cast is either a catalog spell (`spellId`), or
  `spellId: 'custom'` with `custom: {name, dice, die, damageType,
  attackRolls}`.
  - Picking "Custom spell attack" starts from what the card rolled before
    (e.g. Fire Bolt at level 5: 2d10 fire, 1 roll), named "Custom spell".
  - Picking a catalog spell again drops the custom numbers.
  - Adding a spell repeats the last one, custom numbers included.
- **Compile:**
  - `castSpellAttack(build, cast)` gives the `SpellAttack`: the catalog at the
    character's level, or the custom numbers as they are;
  - a custom spell never grows with level and never takes Agonising Blast
    (project rule: Agonising Blast is for Eldritch Blast only);
  - a blank name compiles as "Custom spell".
- **Limits** (`rules.ts`):
  - dice 1–20 per attack roll. BG3's biggest attack-roll spell within level
    12 is Inflict Wounds at slot 6, 8d10 (bg3.wiki: 3d10, +1d10 per slot);
  - attack rolls 1–10. BG3 tops out at 7 (bg3.wiki: Scorching Ray at slot
    6, 3 rays +1 per slot above 2nd), and the API allows 20;
  - dice d4–d12; the damage types a target can resist; the name is at most 60
    characters.
- **UI:**
  - the card's select is now "Spell", with "Custom spell attack" last;
  - a custom card has fields for the name, dice (count and die), damage type
    and attack rolls, a "Spell attack" chip, and a hint that it doesn't grow
    and takes no Agonising Blast;
  - the add button becomes "+ Spell", and the hint "A spell needs a whole
    action".
- **Storage:** custom casts round-trip, and every field is validated.
- **Engine/API:** no change.

## Acceptance criteria

1. Model:
   - switching to custom copies the current numbers (catalog at level, and
     beams);
   - switching back drops them;
   - editing changes only custom casts;
   - adding repeats a custom cast;
   - turn resources are unchanged.
2. Compile:
   - a custom cast compiles to its exact numbers at any level;
   - no Agonising Blast, even with the toggle on and CHA > 0;
   - the blank-name fallback;
   - the title and rolls label.
3. Storage: custom round-trips, and bad dice, rolls, die, type, name, or a
   missing `custom` are rejected. Old saves still load.
4. UI test:
   - add a spell, pick Custom, edit every field, and run. The request
     carries the custom numbers;
   - switch back to a catalog spell.
5. Report shows the custom card. Gates are green, and a real Chrome check
   (desktop and 390 px).

## Acceptance evidence (2026-11-11)

1. `model.test.ts`, "custom spell attacks" (5 tests):
   - switching to custom copies Fire Bolt at level 5 (2d10) and Eldritch
     Blast's 2 beams, and keeps the roll mode;
   - picking custom again keeps the numbers, and a catalog spell drops them;
   - edits touch only that custom cast;
   - adding a spell repeats a custom cast as a separate copy;
   - turn resources match a catalog cast.
2. `compile.test.ts`, "custom spell attacks" (6 tests):
   - exact numbers at levels 1, 5 and 12, with no Agonising Blast (Warlock,
     CHA 18, toggle on);
   - the same to-hit, crit and spec as a catalog cast;
   - a blank name compiles as "Custom spell", and names are trimmed;
   - title, rolls label and summary.
3. `storage.test.ts`: a custom cast at the limits round-trips; 8 rejection
   cases (no `custom`, dice 0 and 21, d20, untyped, 11 rolls, a long name, a
   missing name). The old-save tests pass.
4. `BuildSimulator.test.tsx`, "custom spell attacks" (2 tests):
   - add a spell, pick Custom, edit every field and run. The request step is
     `4. Witch Bolt`: 2d12 lightning, `attack_count` 3, costing 1 action.
     Switching to Bone Chill removes the fields;
   - a custom copy of Eldritch Blast keeps 2 beams and drops Agonising Blast.
5. `renderReport.test.ts`: the custom card reads "1 Witch Bolt Action +7 to
   hit · 2d12 lightning 3 attack rolls, each rolls to hit Custom spell
   attack".
6. **Gates:**
   - vitest 331/331 in 18 files; `tsc -b`; `vite build` (main bundle 214.9
     kB, was 212.5);
   - pytest 379 passed. The backend and fixtures are unchanged.
7. **Real Chrome, against temporary servers started for the check:**
   - Warlock 5 with Action Surge: Eldritch Blast, then a custom Witch Bolt
     (2d12 lightning × 3), against a lightning-resistant target;
   - result 24.16: Witch Bolt 25.39 (hand estimate 25.35), Eldritch Blast
     7.12 + Agonising Blast 4.79 (estimate 11.95), resistance −13.14;
   - at 390 px the custom fields stack, and the "+ Spell" button and labels
     fit;
   - a fix came out of this check: damage types are capitalized, as in the
     other panels.
   - The harness, Chrome profiles and servers are removed.

## Open points (minor)

- Sources with the same name share one row in the damage breakdown, e.g. a
  custom spell named "Fire Bolt" next to a real Fire Bolt.
- A custom spell has no flat damage bonus (e.g. Elemental Affinity); it can
  be added if needed.

## Immediate next action

S11a (saving throws in the engine and API), once the product owner answers
D17 in the roadmap.
