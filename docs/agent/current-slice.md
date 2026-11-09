# Current slice

**S9a: cantrips with attack rolls**

**Status:** `verified` (2026-11-09). The commit follows this file.

S9 is split, so it isn't done in one go: S9a covers cantrips and S9b leveled
spells with slot levels.

**Goal:** a turn can cast attack-roll cantrips alongside weapon attacks, and
runs, charts, comparisons and reports include them.

## Rules (bg3.wiki, accessed 2026-11-09)

- **Spell attack:** d20 + spellcasting modifier + proficiency (Spellcasting
  ability page). Bless, advantage and Halfling Luck apply.
- **Cantrips:**

  | Cantrip | Damage | Range | Attack |
  |---|---|---|---|
  | Fire Bolt | 1d10 fire | 18 m | |
  | Ray of Frost | 1d8 cold | 18 m | |
  | Bone Chill | 1d8 necrotic | 18 m | |
  | Shocking Grasp | 1d8 lightning | 1.5 m | melee |
  | Thorn Whip | 1d6 piercing | 9 m | melee |
  | Eldritch Blast | 1d10 force per beam | 18 m | own attack roll per beam |

  Each costs an action. They gain a die at **character** level 5 and 10;
  Eldritch Blast gains a beam instead.
- **Left out:**
  - Produce Flame: the wiki doesn't say whether its throw is an attack roll;
  - Shocking Grasp's advantage against metal armour, and Ray of Frost's
    doubled damage on a Wet target. The card hints at these, and the user
    sets advantage.
- **Agonising Blast** (Warlock 2): adds the Charisma modifier, unless
  negative, to each Eldritch Blast beam.
- **Crits:**
  - **Spell Sniper:** spell attacks crit one lower, and it stacks;
  - **Improved Critical Hit:** applies to spells too. The product owner
    decided this on 2026-11-09, from the wiki's wording "while attacking".
- **Weapon-only, so not applied to spells:** Sneak Attack, Great Weapon
  Fighting, Savage Attacker, GWM/Sharpshooter All In, Archery, Duelling,
  enchantment, and extra weapon damage.
- **Project rules:**
  - one spellcasting ability per character, Intelligence by default. The
    wiki gives Intelligence as the default for custom non-casters;
  - slots aren't spent (D15).

## Design

- **Model:**
  - `PlannedAttack` becomes a union: a weapon attack
    `{kind: 'weapon', hand}` or a spell `{kind: 'spell', spellId}`. Saves
    without `kind` read back as weapon attacks;
  - new `Character` fields: `spellcastingAbility` and `agonisingBlast`;
    `Feats` gets `spellSniper`.
- **Catalog:** `spells.ts`, data-driven and pinned by tests.
- **Compile:** a cast is one step costing a whole action (`attacks per
  action` units, exact since S8). Eldritch Blast uses `attack_count = beams`.
- **Actions meter:** "Actions used/available", with Extra Attacks left.
  Add buttons: main hand, off hand, cantrip.
- **Cards:** choose the cantrip on its card. The card shows to-hit, damage,
  the number of beams, crits and hints.
- **Character panel:** spellcasting ability (with the spell attack bonus),
  Agonising Blast, and the Spell Sniper feat.
- **Report:** spell cards, the spellcasting ability, features and feats.
- **Preset:** Agonising Warlock 5 (Eldritch Blast, 2 beams).
- **Contract:** a shared fixture for the Warlock, checked by the compile test
  and the API test, with a seeded total and an analytic check.

## Acceptance criteria

1. Catalog values and the scaling tiers are pinned.
2. Model transitions:
   - add or change a spell;
   - room for an attack or a spell with Extra Attack and Action Surge;
   - resources and validation messages.
3. Compile:
   - to-hit parts, dice per tier, beams, the cost in units;
   - Agonising Blast (Eldritch Blast only, positive modifier only);
   - Spell Sniper and Improved Critical Hit thresholds;
   - Bless, Halfling Luck and roll mode;
   - no weapon-only parts;
   - a mixed plan's budget.
4. Storage: old saves (no `kind`, no new fields), spell attacks, an unknown
   spell rejected.
5. UI test: add a cantrip, pick Eldritch Blast, set Charisma and Agonising
   Blast, run. Check the request, the card text, the meter and removal.
6. API contract: the Warlock fixture posts to the real API and gives the
   pinned seeded total, close to the analytic expectation.
7. Report shows spell cards. Gates are green, and a real Chrome run against
   the live backend.

## Acceptance evidence (2026-11-09)

1. `spells.test.ts`: the catalog is pinned to bg3.wiki values, the tiers at
   levels 1, 4, 5, 9, 10 and 12, and dice versus beams.
2. `model.test.ts`:
   - `addSpell` and `setSpell`;
   - `turnResources` with a spell;
   - 9 cases of room for an attack or a spell (Extra Attack, Action Surge,
     off hand);
   - `fillTurn` around spells.

   `validate.test.ts`: the "needs 3 actions" message, and a spells-only turn.
3. `compile.test.ts`:
   - the Warlock fixture equals the compiled request;
   - the to-hit parts;
   - no weapon parts, even with every weapon feat and style on;
   - the modifier from the chosen ability (0, positive, negative);
   - dice and beams by level;
   - Agonising Blast: Eldritch Blast only, positive Charisma only, even when
     casting with another ability;
   - crit thresholds: 20, 19, Spell Sniper 19, 18 → 17, and a weapon
     ignores Spell Sniper;
   - Bless, Halfling Luck and roll mode;
   - costs in units (1 and 2), budget 4;
   - spells never carry Sneak Attack and are skipped for it;
   - summaries and labels.
4. `storage.test.ts`:
   - every preset round-trips;
   - pre-spell saves (no `kind`, no new fields) read back equal;
   - 5 rejection cases.
5. `BuildSimulator.test.tsx`, 4 tests:
   - the Warlock example's card, meter, hint and Agonising Blast toggle, and
     the request equals the fixture;
   - adding a cantrip to the Rogue with Action Surge, then removing it;
   - the Extra Attack hint;
   - switching to Shocking Grasp and Wisdom, and the request sent.

   `renderReport.test.ts`: the spell caster's facts and card.
6. API contract (`test_frontend_contract.py`):
   - the Warlock fixture totals 118,723 (11.87 per turn), against an
     analytic 11.95, within the ±0.15 margin;
   - hit rate 59.5% against 60%;
   - the breakdown is Eldritch Blast plus Agonising Blast.
7. **Gates:**
   - pytest: 379 tests, 100% coverage; ruff; mypy strict;
   - vitest: 304/304 in 18 files; `tsc -b`; `vite build` (main bundle
     212.4 kB, up from 206.0).
8. **Real Chrome against the live backend:**
   - the Warlock with the Rogue pinned: 11.87, −4.34 vs A, and the chart and
     breakdown work;
   - Fighter 5 with Action Surge, an Attack action and Eldritch Blast: the
     meter reads "2/2 · 2 attacks per Attack action · 1 Extra Attack left";
     Eldritch Blast crits on 19–20; the main-hand button stays available;
     the cantrip hint shows.
   - Wording fixed after review: "Your weapon attacks use…", and the
     cantrip hint now names the Extra Attack left.

## Open points (minor)

- Items that add to spell attack rolls (e.g. "+1 spell attack") aren't in
  the build model.
- Produce Flame, Ray of Frost's Wet doubling, and Shocking Grasp's automatic
  advantage aren't modeled; the card says so for the last two.
- The main bundle grew 6.4 kB, from the catalog and the cantrip UI.

## Immediate next action

S9b, leveled attack spells with a slot level (Guiding Bolt, Inflict Wounds,
Chromatic Orb, Scorching Ray), when the product owner says go.
