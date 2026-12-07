# S12: Bonuses from gear and effects

**Status:** done (2026-12-07, `50575cf`) · **Size:** M · **Depends on:** nothing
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
