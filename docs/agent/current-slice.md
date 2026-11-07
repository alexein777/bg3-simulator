# Current slice

**S4: Once-per-turn damage rider (Sneak Attack) in the engine**

**Status:** `verified` and committed on `master` (`feat: Add once-per-turn
damage riders such as Sneak Attack`).

## What it does

`AttackProfile.once_per_turn_damage` holds riders such as 2d6 Sneak Attack.

- Each turn, a rider is added to the **first attack that hits** among the
  attacks listing it.
- On a crit, its dice double.
- It's attributed to its own source.
- It resets the next turn.

Riders are identified by their source, so the main-hand and off-hand attacks
share one use per turn. Project rule D6: the rider is used greedily, never
held back for a crit, and only on the attacker's own turn.

## Acceptance evidence (2026-11-07)

1. **Scripted-dice tests** (`tests/engine/test_turn.py`) cover:
   - first hit only;
   - main hand misses and the off hand hits;
   - an attack that doesn't list the rider doesn't spend it;
   - crit doubling;
   - reset on the next turn.

   Domain, damage, and attack tests cover tuple storage, duplicate sources,
   rider roll order, spent riders, and misses.
2. **Analytic check** (`tests/scenarios/test_once_per_turn_damage.py`). Three
   daggers with advantage vs AC 16 over 40k seeded turns give 7.76 Sneak Attack
   damage per turn, against an expected 7.78. Wiring Sneak Attack to the main
   hand only, as the notebook does, gives 6.56.
3. **Plans without riders are unaffected.** The golden snapshot is identical to
   S3, and the existing seeded pins are unchanged. A new pin covers a Sneak
   Attack plan.
4. **Gates:**
   - 264 tests, 100% coverage
   - ruff and format clean
   - mypy clean (88 files)

## Immediate next action

S5: expose riders in the API and UI. Decide the UI shape during planning: a
per-attack "once per turn" damage list, or a plan-level Sneak Attack with
per-step checkboxes.
