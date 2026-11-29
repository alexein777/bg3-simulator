# Current slice

**S9b: leveled attack spells with a slot level (presets)**

**Status:** `verified` (2026-11-29). The commit follows this file.

**Goal:** a spell card can cast Guiding Bolt, Chromatic Orb, Inflict Wounds
or Scorching Ray with a chosen slot level. The slot changes the damage (or
the rays) and is never spent. They are templates over the generic spell
attack (S9g), so compile and the engine don't change.

Product owner, 2026-11-29: "We keep it as-is. Let's go then with S9b -
leveled spells". D15: a slot can be chosen to change damage, and slots
aren't spent.

## Rules (bg3.wiki, accessed 2026-11-29)

| Spell | Level | Damage | Per slot above | Attack | Range |
|---|---|---|---|---|---|
| Guiding Bolt | 1 | 4d6 radiant | +1d6 | "Attack Roll" (type not stated) | 18 m |
| Chromatic Orb | 1 | 3d8 thunder, or 2d8 acid, cold, fire, lightning or poison | +1d8 | "Attack Roll" (type not stated) | 18 m |
| Inflict Wounds | 1 | 3d10 necrotic | +1d10 | melee spell attack | 1.5 m |
| Scorching Ray | 2 | 3 rays of 2d6 fire, each its own attack roll | +1 ray | ranged spell attack | 18 m |

- Each costs an action and a slot of its level or higher. Slots run from
  level 1 to 6.
- **Full casters:** level-N slots arrive at character level 2N−1 (bg3.wiki,
  Spells, the "Spell slots" table, 1 to 12). Pact Magic and multiclass
  levels differ.
- **Not modeled** (each card says so):
  - Guiding Bolt's advantage on the next attack against the target;
  - Chromatic Orb's surface (for the 2d8 types).
- Guiding Bolt and Chromatic Orb show as ranged spell attacks. That's
  inferred from their 18 m range (the wiki doesn't say), and is for display
  only.

## Design

- **`spells.ts`:**
  - `SpellDefinition.level`: 0 for a cantrip, else the lowest slot;
  - `perCantripTier` becomes `growth`: one step is a cantrip tier for a
    cantrip, or a slot above the spell's level for a leveled spell;
  - `variants`: Chromatic Orb's damage types, each with its own base dice;
  - `spellAttackAt(spell, characterLevel, {slot, damageType})` throws on a
    slot out of range, a slot for a cantrip, or an unknown variant;
  - `rollsName` for Scorching Ray is 'rays'.
- **`model.ts`:**
  - a catalog cast can have `slot` and `damageType`; absent means the
    lowest slot or the first variant;
  - `setSpellSlot` and `setSpellVariant`;
  - `setSpell` drops both, `addSpell` repeats them, and converting to a
    custom spell copies the upcast numbers.
- **`rules.ts`:** `MAX_SPELL_SLOT = 6`, and `fullCasterMaxSlot(level)`.
- **UI:**
  - the Spell select groups "Level 1 spells" and "Level 2 spells";
  - a leveled card has a "Spell slot" select (its level to 6);
  - Chromatic Orb has a "Damage type" select ("Thunder (3d8)", "Fire
    (2d8)"…);
  - a chip like "Level 3 slot", in the report too;
  - a non-blocking hint when the slot is above a full caster's at the
    character level.
- **Storage:**
  - slot and type are validated;
  - absent stays absent;
  - a slot on a cantrip is dropped.
- **Engine, API and compile functions:** unchanged.

## Acceptance criteria

1. The catalog is pinned to the wiki numbers, and scaling is checked by slot:
   - Scorching Ray: 3, 4, 5 and 7 rays at slots 2, 3, 4 and 6;
   - Inflict Wounds: 3d10 and 8d10;
   - Guiding Bolt: 4d6 and 9d6;
   - Chromatic Orb: 3d8 thunder, 2d8 fire, 4d8 fire at slot 3.

   Errors are tested.
2. Model:
   - set and clear the slot and type;
   - repeat them;
   - custom conversion copies the upcast numbers;
   - invalid inputs throw.
3. Compile: the exact upcast steps; cantrips are unchanged (fixtures equal).
4. Storage: round-trip; rejections; a cantrip's slot is dropped.
5. UI test:
   - Scorching Ray at slot 4 sends 5 rays of 2d6;
   - Chromatic Orb's type;
   - the slot hint.

   Report: the slot chip. Gates are green, and a real Chrome check.

## Acceptance evidence (2026-11-29)

1. **`spells.test.ts`:**
   - the catalog's level, base dice, rolls, type, delivery and range for
     all 10 spells;
   - growth and `rollsName` per spell;
   - Chromatic Orb's six variants (only it has any);
   - 10 slot cases: Scorching Ray 3/4/5/7 rays, Inflict Wounds 3d10/8d10,
     Guiding Bolt 4d6/9d6, Chromatic Orb 3d8/6d8;
   - the default slot whatever the character level;
   - Chromatic Orb fire 2d8 → 4d8 at slot 3, thunder 5d8;
   - 6 rejections (slot 1 for Scorching Ray, 7, 2.5, a slot on a cantrip,
     radiant Orb, a type on Inflict Wounds).
2. **`model.test.ts`** (6 tests):
   - no slot by default;
   - set and check slot and type;
   - only catalog casts are touched;
   - another spell drops them, and the same spell keeps them;
   - `addSpell` repeats them;
   - custom copies keep 5 rays of 2d6 and the Orb's 2d8 fire.
3. **`compile.test.ts`** (4 tests):
   - the exact Scorching Ray step at slot 4 (`attack_count` 5) and its "5
     rays" label;
   - Inflict Wounds 3d10 → 5d10, Guiding Bolt 5d6, Orb 3d8 thunder → 3d8
     fire at slot 2;
   - no Agonising Blast; Spell Sniper 19; the roll mode;
   - `fullCasterMaxSlot` for 10 levels.

   The cantrip fixtures are unchanged (byte-equal JSON).
4. **`storage.test.ts`:**
   - slots and types round-trip, and absent ones stay absent;
   - a cantrip's stray slot and type are dropped;
   - 3 rejections (slot below level, above 6, a type the Orb can't deal).
5. **UI tests** (2):
   - the Warlock's card picks Scorching Ray: slot 2, 3 rays, "Level 2
     slot", no hint;
   - slot 4 gives 5 rays and the full-caster hint, and the request has
     `attack_count` 5 of 2d6 fire;
   - Chromatic Orb thunder 3d8 becomes fire at slot 3, 4d8.

   Report test: "1 Scorching Ray Action +7 to hit · 2d6 fire 5 rays, each
   rolls to hit Level 4 slot".
6. **Gates:**
   - vitest 411/411 in 18 files; `tsc -b`; `vite build` (main bundle 224.9
     kB, was 221.4);
   - pytest 433 passed. The backend and fixtures are unchanged.
7. **Real Chrome against the user's servers:** Warlock 5 with Action
   Surge, Scorching Ray at slot 3 (4 rays), then a fire Chromatic Orb at
   slot 4 (5d8):
   - 32.65 ±0.32 per turn against an analytic 32.83; Scorching Ray 18.12
     (18.2 expected), Chromatic Orb 14.53 (14.63);
   - the full-caster hint shows on the Orb; at 390 px the slot and type
     pickers stack;
   - a fix came out of this check: the type picker read "Fire (2d8)" next
     to a 5d8 summary, so it now says "Fire (2d8 base)";
   - the harness and the Chrome profiles are removed.

## Open points (minor)

- Guiding Bolt's advantage for the next attack and Chromatic Orb's surface
  aren't modeled (the cards say so).
- The full-caster hint doesn't know Pact Magic or multiclass slot levels.

## Immediate next action

S11b (save spells as templates: Toll the Dead, Sacred Flame, Fireball), when
the product owner says go.
