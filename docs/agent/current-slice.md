# Current slice

**S11a: saving throws in the engine and API**

**Status:** `verified` (2026-11-11). The commit follows this file.

**Goal:** a turn step can force the target to make a saving throw. Its damage
is full on a failure, and half or none on a success. It's resolved by the
engine and the API, and adds into the turn total and the damage breakdown.

Product owner, 2026-11-11: "successful save first, then resistance or
vulnerability. 1-4 steps as you mentioned … proceed with saving throws. After
that, we go with saving throw statistics apart from the current ones."

## Rules

**bg3.wiki, Saving throw (accessed 2026-11-11):**
- d20 + bonus; meeting the DC succeeds;
- naturals don't automatically succeed or fail;
- spell save DC = 8 + proficiency + spellcasting modifier. The client
  computes it (S11c); the engine takes a DC.

**D17, answered:**
1. Halve for a successful save first, then apply resistance, vulnerability
   and immunity.
2. Halve each damage type's total, rounded down, as resistance does.
3. Target save bonuses default to +0.
4. Save statistics are a separate later slice; existing statistics stay
   about attack rolls.

**Project rules:**
- no crits on saves: bg3.wiki, Damage, says a crit is a natural 20 "on an
  attack roll";
- no once-per-turn riders on saves: Sneak Attack needs an attack roll, and
  a save step has no riders;
- the target's d20 spec (advantage, disadvantage, Halfling Luck) is per
  save step, like an attack's.

## Design

- **Domain:**
  - `Ability` (types);
  - `domain/saves.py`: `SaveOnSuccess` (HALF or NONE), `SaveBonuses` (six
    ints, 0 by default), `SaveProfile` (name, dc ≥ 1, ability, damage,
    on_success, spec) and `SaveResult` (natural_roll, bonus, dc, damage;
    `succeeded` is natural + bonus ≥ dc);
  - `TurnStep.save` (a step makes attack rolls or forces a save, not both;
    `attack_count` stays 1);
  - `TurnResult.saves`, and `total_damage` includes them. `had_hit` and the
    other predicates stay about attacks.
- **Engine (`engine/saves.py`):**
  - `resolve_save`: the d20 for the target's spec, then the damage. Dice
    roll once and never crit; nothing is rolled on a NONE success.
  - `halve_on_save` adds one change row per damage type ("Successful save:
    fire", CONDITION kind); then `apply_defenses` on the whole thing, as one
    instance.
  - The turn resolves save steps in order, and `save_bonuses` is threaded
    like `defenses`: turn, simulation, sweeps, `_AcJob`.
- **Reporting:**
  - `TurnStats` adds save damage to turn totals and sources; the rates
    count attack rolls only;
  - `aggregate.py` counts saves;
  - a run with no attack rolls still can't produce rates.
- **Application/API:**
  - `save_bonuses` in the DTOs;
  - `TurnStepRequestSchema` gets `attack` or `save` (exactly one);
  - `SaveProfileRequestSchema` (dc 1–50);
  - `target_saves` (each −10 to +30) on both requests;
  - a plan with no attack step gets a 422: save-only turns wait for the
    save statistics slice.
- **Frontend:** no change. Its request types are a valid subset (it always
  sends `attack`); saves arrive in S11c.

## Acceptance criteria

1. Domain: validation, bonus lookup, the success boundary, step
   exclusivity, and turn totals.
2. Engine, with scripted dice:
   - failure is full damage, and a natural 20 that misses the DC is still a
     failure with dice rolled once;
   - a natural 1 that meets the DC succeeds;
   - HALF rounds down per damage type;
   - NONE rolls no damage dice;
   - order: save then resistance, vulnerability (13 → 6 → 12) and immunity;
   - the target's advantage and Halfling Luck.
3. Turn: mixed attack and save steps:
   - totals and order;
   - saves don't consume or trigger Sneak Attack;
   - conditions ignore saves;
   - costs are paid.
4. Reporting: save damage is in totals, means and sources; rates are from
   attacks only.
5. API:
   - a save step with target saves gives the breakdown rows;
   - the large-run mean matches the analytic value: 8d6 fire, DC 15 vs +2,
     is 22.30;
   - 422s for both or neither of attack and save, a save with
     `attack_count` 2, DC 0, a bad ability, a bonus out of range, and a
     save-only plan.
6. Existing seeded results are unchanged: the frontend contract totals
   pass. All gates are green.

## Acceptance evidence (2026-11-11)

1. `tests/domain/test_saves.py` (10 tests):
   - bonus lookup, and +0 by default;
   - success at the DC, natural 1 succeeding and natural 20 failing;
   - `dc ≥ 1`, and the d20 face range;
   - attack or save, not both; no `attack_count` 2 on a save;
   - turn totals include saves, and `had_hit` ignores them.
2. `tests/engine/test_saves.py` (15 tests, scripted dice):
   - a failure takes full damage;
   - a natural 20 below the DC rolls the dice once;
   - a natural 1 meeting the DC succeeds;
   - per-type rounding: 5 fire + 3 cold is 2 + 1;
   - halving per type's total, including a zero total;
   - NONE draws no damage dice;
   - D17 order: 13 → 6 → 3 resisted, → 12 vulnerable, → 0 immune;
   - defenses on a failure;
   - the target's advantage, disadvantage and Halfling Luck;
   - the exact expectation 11/2 for 2d6, DC 15 vs +2, from the full
     distribution.
3. `tests/scenarios/test_saving_throws.py` (9 tests):
   - a save then a Sneak Attack attack in one turn (the save doesn't spend
     Sneak Attack), with exact draws;
   - `HadHit` ignores a failed save;
   - the bonus is taken by ability;
   - a save step pays its cost;
   - runs, `sweep_ac` and `sweep_ac_seeded` pass the bonuses on;
   - `TurnStats` and the aggregates count save damage, with rates from
     attacks only.
4. **API** (`test_simulations.py`, 14 new cases):
   - mapping of save steps and `target_saves` for `/turns` and sweeps;
   - 100,000 turns of 8d6 Fireball vs DEX +2: Fireball +28.02 and
     "Successful save: fire" −5.69, so 22.33 against an analytic 22.30;
   - a sweep row equals `/turns`;
   - 422s for attack and save together, neither, `attack_count` 2, DC 0 and
     51, a bad ability, a bad `on_success`, a bonus of 31 or −11, an unknown
     ability key, and a save-only plan (`use_case_validation_error`) on both
     endpoints.
5. **Unchanged:** all 379 earlier tests pass, including the seeded
   regression pins and the frontend contract totals (Rogue 162,088, Warlock
   118,723). The frontend isn't touched.
6. **Gates:** pytest 427 passed with 100% branch coverage; ruff check and
   format; mypy strict (101 files).

## Open points (minor)

- The frontend's request types don't include `save` or `target_saves`; they
  come with S11c. Its types are still a valid subset of the API.
- `TurnStats.add` repeats its per-source loop for saves, to keep the hot path
  free of extra calls.

## Immediate next action

S11s (save statistics, separate from the attack ones), when the product owner
says go.
