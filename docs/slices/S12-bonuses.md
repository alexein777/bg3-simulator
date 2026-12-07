# S12: Bonuses from gear and effects

**Status:** done (2026-12-07, `50575cf`; follow-up `71b2469`) · **Size:** M · **Depends on:** nothing
(the API already takes any attack-roll and damage components). Added before
L5's deploy, at the product owner's request.

## Goal

A player can add what their gear and effects give, such as a ring's extra
damage or Arcane Acuity: to weapon attacks and to spells, on top of what the
simulator already models.

## Why

The product owner (2026-12-07): a custom spell can't add a bonus to its
attack roll (flat or dice) or extra damage (flat or dice, with a type), and
items in the game change attacks beyond the weapon and proficiency. Arcane
Acuity, for example: "+1 bonus to its spell Attack Rolls and spell
Difficulty Class for each remaining turn", up to 10 turns
([bg3.wiki](https://bg3.wiki/wiki/Arcane_Acuity), accessed 2026-12-07).
Before S12, the only extras were a weapon's enchantment (+0 to +3), its
extra damage dice, Bless, Hex and Hunter's Mark.

## Scope

- **In:**
  - an "Other bonuses" panel for the whole build, in two groups: weapon
    attacks and spells;
  - each group: an attack roll bonus, an attack roll die, and extra damage
    on a hit (dice or a flat amount, each with a damage type);
  - spells also: a spell save DC bonus;
  - a weapon's own extra damage can be a flat amount too;
  - saved builds, the report and the Character panel's spell numbers.
- **Out:**
  - extra damage on saving-throw spells (bonuses that add to a spell's
    damage, like Empowered Evocation): one rule for "on a hit" is clear,
    and a save spell has no hit. A custom save spell can carry more dice;
  - bonuses for one attack or one spell only: the bonuses apply to the
    whole group. Most gear works that way;
  - penalties (Bane's −1d4).

## Design

As first built. The follow-up at the end replaces the bonus shapes with
named rows of typed dice.

- `model.ts`: `Build.bonuses = { weapons, spells }`. Each group has
  `attackRoll` (0–10), `attackDie` (`none`, 1d4–1d12) and `extraDamage`;
  spells also `saveDc` (0–10). `ExtraDamage.dice` becomes `amount`: dice
  such as `1d4`, or a flat amount `1`–`10`. Saved builds without `bonuses`
  get none, and a stored `dice` is read as `amount`.
- `compile.ts`:
  - weapon attacks add the weapon group's components: the attack roll
    bonus and die beside Bless's, and extra damage with the attack's dice
    modifiers (GWF, Savage Attacker), like a weapon's own extra damage;
  - spell attacks add the spell group's: attack roll bonus and die, and
    extra damage on each attack roll's hit (each Eldritch Blast beam), with
    no dice modifiers;
  - save spells: `spellSaveDc` adds the DC bonus;
  - flat extra damage is a component with no dice: on a crit it's added
    once (the engine's rule, BG3-confirmed), and it takes no dice modifiers.
- UI: `BonusesPanel` after Equipment. The extra damage rows are one shared
  component with the weapon slots. The Character panel's spell line and the
  report include the bonuses.

## Acceptance criteria

1. Each bonus changes the compiled request as designed, and with no
   bonuses the request is unchanged (the showcase test still passes).
2. Old saved builds load with no bonuses; a stored `dice` loads as
   `amount`; bad values are refused with the field's path.
3. The panel edits every field; the Character panel's spell line and the
   report show the bonuses.
4. Chromium at 1280 and 390 px: the panel fits, and a run with a spell
   bonus works, with no console errors.
5. `mechanics.md` records the rules; README, roadmap and history are
   updated.

## Open questions

None. The design (bonuses by group, not per card) was the agent's call,
delegated by the product owner.

## Follow-up: typed amounts, names, and the cards (`71b2469`)

The product owner (2026-12-07), after trying S12:

- "Why not allow users to type flat bonus and type the number of dice (but
  be constrained to only select d4, d6, d8, d10, d12 and d20 dice)?"
- Custom attacks, spells and bonuses should have optional names, to
  remember what each one is.
- Bonuses should be visible on the turn's attack cards, in a smaller font.

What changed:

- **Rows:** each group is a list of rows, not one value of each kind.
  Weapon attacks: `toHit` and `extraDamage`. Spells: also `saveDc`.
- **Amounts:** a row is 0–20 dice of d4, d6, d8, d10, d12 or d20, plus a flat
  0–20 (`BonusRoll`). A save DC row is a flat 0–20. A weapon's own extra
  damage uses the same rows.
- **Names:** every row has an optional name (up to 60 characters). A named
  row is its own source in the request, so the breakdown shows it by name.
  Custom spell attacks and custom save spells already had optional names.
- **Cards:** each attack card, in the app and the report, lists its bonuses
  in small print: "Bonuses: Arcane Acuity +3 to hit · Staff of Fire +2d6
  fire".
- **Limits:** at most 10 rows per list, so the cost of a click stays
  bounded. A row with 0 dice and 0 flat is left out of the request.
- **Saved builds:** a weapon's extra damage saved before S12 as `dice`
  becomes a row. S12's first shape (`amount`, `attackRoll`) was never
  pushed, so it isn't migrated: such a save loads with a notice and keeps a
  copy, as any unreadable part does.

Verified: frontend typecheck, 547 tests and the build. Headless Chromium on
the compose site, at 1280 and 390 px: no overflow and no console errors. A
Warlock run, +10 to hit against AC 16, so each beam hits 75% and crits 5%:
Staff of Fire 2d6 gave 11.23 per turn (2 × 0.80 × 7 = 11.2 expected); a flat
2 radiant gave 3.00 (2 × 0.75 × 2 = 3.0). The smoke test passed.
