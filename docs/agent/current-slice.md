# Current slice

**S10: Hex and Hunter's Mark on the target**

**Status:** `verified` (2026-11-30). The commit follows this file.

**Goal:** a turn can have Hex or Hunter's Mark already on the target (cast on
an earlier turn). Every qualifying hit then adds 1d6, per attack roll, so
each beam or ray that hits gets it.

Product owner, 2026-11-30: "Go. If i recall, it applies only to ranged
attacks, so no melee attacks should be affected?" bg3.wiki says otherwise
(below), so the slice follows the wiki and the report says so.

## Rules (bg3.wiki, accessed 2026-11-30)

- **Hex** (level 1, bonus action, concentration):
  - "only triggered by hitting the target with a successful Attack Roll";
  - melee or ranged weapon attacks, and spell attacks: each Eldritch Blast
    beam and each Scorching Ray ray that hits;
  - not saves (Fireball) or other damage;
  - +1d6 necrotic.
- **Hunter's Mark** (level 1, bonus action, concentration):
  - "whenever you hit it with a weapon attack": melee or ranged;
  - not unarmed attacks or spells;
  - +1d6 of the weapon's damage type ("Weapon").
- **Neither is ranged-only.**
- **Project rules:**
  - **one at a time:** both need concentration, so the turn picks None, Hex
    or Hunter's Mark;
  - **already on the target:** the toggle means it was cast on an earlier
    turn, so this turn spends no bonus action on it. Casting it this turn
    isn't modeled;
  - **crits double its dice,** like every damage die of an attack. Inferred:
    the wiki doesn't say;
  - **GWF and Savage Attacker:** on a weapon attack they apply to its dice
    too, as they do to extra weapon damage. Inferred;
  - it's part of the attack's damage instance for resistances (as extra
    weapon damage is).

## Design

- **Model:**
  - `Turn.mark`: `'none' | 'hex' | 'hunters_mark'`, `'none'` by default;
  - storage reads it with that default.
- **Compile:**
  - `markDamage(build, weaponType | null, diceModifiers)` adds a component:
    `{kind: 'spell', name: 'Hex'}` 1d6 necrotic on every attack-roll step,
    or `{kind: 'spell', name: "Hunter's Mark"}` 1d6 of the weapon's type on
    weapon steps;
  - save steps are unchanged.
- **UI:**
  - the Turn panel gets "Mark on the target: None / Hex / Hunter's Mark",
    with a hint per choice;
  - cards show a chip ("Hex", "Hunter's Mark"), and the damage line shows
    "+ 1d6 necrotic";
  - the report has a Turn fact.
- **Engine and API:** unchanged.

## Acceptance criteria

1. Compile:
   - Hex on weapon attacks (main and off hand) and spell attacks (2 beams
     each get it), never on saves;
   - Hunter's Mark on weapon attacks only, with the weapon's type;
   - dice modifiers follow the weapon attack;
   - Sneak Attack is unaffected;
   - `none` leaves every fixture unchanged.
2. Model and storage: the default, round-trip, rejection.
3. UI test: pick Hex on the Warlock, then the card and request; Hunter's
   Mark on the Rogue. Report fact.
4. Gates are green, and a real Chrome check with an analytic value.

## Acceptance evidence (2026-11-30)

1. **Compile** (4 tests):
   - Hex adds 1d6 necrotic to Eldritch Blast (2 beams), the Rogue's daggers
     and a shortbow, with the greataxe's GWF and Savage Attacker;
   - Hunter's Mark is the weapon's type, and isn't on spells;
   - no mark on Fireball;
   - no mark leaves the fixtures equal.
2. **Storage:** round-trip, the 'none' default, and a rejection.
3. **UI** (2 tests): Hex on the Warlock (card, hint, request); Hunter's Mark
   on the Rogue (not on a cantrip). The report test checks the chip and the
   fact.
4. **Gates:**
   - vitest 444/444; `tsc -b`; `vite build` (228.7 kB);
   - pytest 433; the backend and fixtures are unchanged;
   - one load flake passed on rerun.
5. **Real Chrome against the user's servers:**
   - Warlock 5 with Hex: 16.45 ±0.21 per turn against 16.50;
   - Hex 4.54 against 4.55;
   - at 390 px everything fits.

## Open points (minor)

- Casting the mark this turn (a bonus action) isn't modeled.
- Crit doubling and GWF or Savage Attacker on the mark's die are inferred.

## Immediate next action

The spell plan is done; the next slice is the product owner's pick.
