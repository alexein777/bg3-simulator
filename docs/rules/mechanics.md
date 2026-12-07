# Mechanics register: BG3 facts vs engine behavior

Every rule the engine implements (or the notebook models by hand) is listed here
with its evidence class. Update this file whenever a rule changes.

**Evidence classes**

- **BG3-confirmed**: stated on a community wiki page (bg3.wiki). The wiki is not an
  official Larian source; patch numbers are as the wiki states them.
- **BG3-inferred**: derived from wiki data (for example, probability tables) and not
  stated in the text.
- **Tabletop**: D&D 5e rule. It doesn't automatically apply to BG3.
- **Project rule**: a deliberate simulator choice or approximation.
- **Unknown**: not established.

Sources accessed 2026-11-07. Unless a page says otherwise, game version means
"current at the time of access" (post patch 7).

## Attack roll resolution

| Mechanic | Engine behavior | Class | Status |
|---|---|---|---|
| Natural 1 always misses | `classify_attack_roll`, `engine/resolution.py:39` | BG3-confirmed ([Attack roll]) | Matches |
| Natural roll ≥ `crit_min` is a crit and hits regardless of AC, including expanded ranges (19–20) | `engine/resolution.py:41` | BG3-confirmed ([Critical hit]) | Matches |
| Total ≥ AC hits | `engine/resolution.py:43` | BG3-confirmed ([Attack roll]) | Matches |
| Crit-immune targets (Adamantine armour etc.): a nat 20 is "treated as a 20" | Not modeled | BG3-confirmed ([Critical hit]) | Not modeled |
| Attack bonus = sum of user-supplied flat/dice components (ability, proficiency, enchantment, Bless-like dice) | `roll_attack_bonus`, `engine/resolution.py:13` | Data-driven. The formula `d20 + ability + proficiency (+enchant)` is BG3-confirmed ([Attack roll]) | User supplies values |

## d20 modifiers

| Mechanic | Engine behavior | Class | Status |
|---|---|---|---|
| Advantage/disadvantage: roll 2d20 and keep the higher/lower | `engine/rolls.py:21-25` | BG3-confirmed | Matches |
| Multiple sources don't stack. Any advantage plus any disadvantage gives a normal roll | Not modeled. The user picks the net `RollMode` per attack | BG3-confirmed ([Advantage]) | Not modeled |
| **Halfling Luck**: every d20 showing a natural 1 is rerolled once and the new value kept, even if it's 1 again. With advantage or disadvantage, each die is rerolled independently | `_roll_d20`, `engine/rolls.py:29`, used for each die by `roll_d20_test` | BG3-confirmed for advantage (patch 6+): one 1 is rerolled, and both are rerolled if both dice show 1 ([Halfling Luck]). The disadvantage behavior isn't stated in the text, but the wiki's "Chances of succeeding" table matches independent per-die rerolls exactly (target 3: 99.7% with advantage, 89.3% with disadvantage) | **Matches.** Fixed in S3; the engine used to reroll only the first die (commit `bb36495`). `test_halfling_luck_success_chances_match_the_bg3_wiki_table` computes exact chances and checks them against the wiki table |

## Damage

| Mechanic | Engine behavior | Class | Status |
|---|---|---|---|
| Crit doubles the damage dice, and flat bonuses are added once | `engine/damage.py:26` and `_roll_component` (`:39`) roll each component's pool twice and add flat once | BG3-confirmed ([Critical hit]) | Matches |
| Flat-only damage (no dice) can crit but gets no extra damage | `engine/damage.py:43` skips dice when `pool is None`; the flat bonus is added once on HIT and CRIT | BG3-confirmed ([Critical hit]) | Matches. Fixed in R0 (it used to crash), with a regression test |
| Dice modifiers apply to each pool roll, including crit dice | `roll_pool`, `engine/rolls.py:31`, called for each crit roll. Modifiers require a pool (`domain/damages.py:34`) | BG3-inferred. The GWF wiki's halberd example implies the reroll applies to crit dice | Matches the inference |
| Great Weapon Fighting: a die showing 1 or 2 is rerolled once and the new result is kept | `RerollOnceIfIn({1,2})`, `engine/dice_modifiers.py:11` | BG3-confirmed ([GWF]). Applies to two-handed melee and to versatile weapons with an empty off-hand. In BG3 it also rerolls smite/superiority/coating dice, unlike 5e | Matches. The user attaches it to the right components |
| Savage Attacker: each damage die is rolled twice and the higher kept, on every melee weapon attack. GWF applies first. Since patch 7 it also applies to Sneak Attack dice | `RollEachDieTwiceKeepHigher`, `engine/dice_modifiers.py:48`. Order follows the modifier sequence. The API's `dice_modifiers` always applies GWF first, whatever order a request uses (`api/mappers.py`) | BG3-confirmed ([Savage Attacker]). The wiki gives no once-per-turn limit | Matches. In the notebook, the user orders the modifiers GWF then Savage. The notebook's description string says "once per turn", but its behavior (every attack) matches BG3 |
| Resistance halves a damage type's total (rounded down), vulnerability doubles it, immunity makes it 0. Each damage type is handled separately | `taken_amount` and `apply_defenses`, `engine/defenses.py`. Applied last, after crit dice and every bonus. It rolls nothing, so seeded dice are unchanged | BG3-confirmed ([Resistance], [Damage types]; accessed 2026-11-09, no patch stated) | Matches (R1) |
| Resistance and vulnerability to the same type cancel out. Immunity beats both. Several sources of one property don't stack | `damage_taken`, `engine/defenses.py`. `DamageDefenses` (`domain/defenses.py`) holds three sets of types | BG3-confirmed ([Resistance], [Damage types]) | Matches (R1) |
| What one "total" covers: each damage instance's total of a type is rounded once, not each component. An attack's own damage (weapon dice, ability, enchantment, feats, extra damage) is one instance. Each once-per-turn rider (Sneak Attack) is its own | `defend_attack`, `engine/defenses.py` | The per-type total is BG3-confirmed. Sneak Attack used as the post-hit reaction being a separate damage source is BG3-documented ([Damage mechanics]); the UI's Sneak Attack is that reaction. Rounding per instance is inferred from those | Project rule. Per-component rounding would lose up to 0.5 per odd component. Separate Sneak Attack rounding costs at most 1 point per hit against a resistant target |
| The damage breakdown under defenses | The rolled contributions stay as rolled. Each changed type adds a row from a `condition` source, e.g. "Resistance: piercing" (negative) or "Vulnerability: fire" (positive), so the rows still add up to the damage dealt | Project rule (presentation). Splitting a rounded half across sources in whole points always shorted small bonuses: a +1 enchantment showed 0 against resistance | Exact |
| Resistance that only applies to non-magical damage (some BG3 creatures) | Not modeled: every resistance applies to all damage, magical or not | BG3-confirmed that it exists ([Resistance]) | Not modeled |
| Effects that ignore resistance (e.g. Hellfire) | Not modeled | BG3-confirmed ([Damage mechanics]) | Not modeled |

## Action economy and turn structure

| Mechanic | Engine behavior | Class | Status |
|---|---|---|---|
| One action and one bonus action per turn by default. The budget is configurable (for example Thief Fast Hands = 2 bonus actions, Action Surge = 2 actions) | `TurnBudgetSpec`, `domain/turns.py:120` | BG3-confirmed for the defaults. Extra resources are user-supplied | Matches |
| Off-hand attack costs a bonus action and adds no ability modifier to damage unless the Two-Weapon Fighting style is taken | User data in the notebook (off-hand `flat_bonus` without DEX). The UI applies it automatically (see "UI build rules") | BG3-confirmed ([Two-Weapon Fighting]) | Matches in the UI |
| Attacks can't be free | `domain/turns.py:77` | Project rule | Enforced |
| One action, several attack rolls: each Eldritch Blast beam and each Scorching Ray ray has its own attack roll | `TurnStep.attack_count` (`domain/turns.py`): the cost is paid once, then the attack is rolled that many times. Each roll is a full attack (riders, defenses) and counts in the hit rates. The condition is checked once, before the step | BG3-confirmed ([Eldritch Blast], [Scorching Ray]) | Engine and API (S8). The UI uses it from S9 (spells) |
| Conditional steps (for example "if a hit landed") are optional, don't count toward required budget, and are skipped if unaffordable | `domain/validation.py:19`, `engine/turn.py:38-40` | Project rule | Enforced, but not exposed via the API |
| Extra Attack (two attacks per Attack action; three with Improved Extra Attack at Fighter 11). Action Surge's action gets it too; bonus-action attacks don't ([Extra Attack]) | No engine concept. The UI compiles it as extra actions: the budget has `actions × attacks per action` actions, and each main-hand attack costs one | BG3-confirmed | Exact for UI plans. It stays exact once a spell costs a whole action (`attacks per action` units): with `m` weapon attacks and `c` casts, `m + a·c ≤ a·A ⟺ ⌈m/a⌉ + c ≤ A`. It also allows main hand, then off hand, then the Extra Attack, which grouping an Attack action into one step wouldn't (S8 review). Hand-built plans use the same trick |

## Riders and once-per-turn effects

| Mechanic | BG3 facts | Engine | Status |
|---|---|---|---|
| Sneak Attack (melee) | Needs a finesse weapon (or ranged for the ranged variant). Triggers with advantage on the target, or with an ally within 1.5 m when you don't have disadvantage. Blocked by disadvantage. 1d6 at rogue level 1 and 2d6 at level 3, scaling to 6d6 at level 11. **Once per round**, refreshing after the rogue's turn ends. Usable as the action, or as a post-hit reaction after any finesse attack lands (no reaction resource cost). Has a crit variant ([Sneak Attack]) | `AttackProfile.once_per_turn_damage` (`domain/attacks.py:65`). It's added to the first attack that hits each turn among the attacks listing it (`engine/turn.py:65`). Its dice double on a crit, and it's attributed to its own source. Eligibility is decided by which attacks list it; the engine doesn't check finesse, advantage, adjacency, or disadvantage | **Supported in the engine (S4), the API and the UI (2026-11-08).** The UI decides eligibility from the BG3 conditions (see "UI build rules"). Project rule D6: the rider is used greedily on the first eligible hit, never held for a later crit, and only on the rogue's own turn. Savage Attacker on Sneak Attack dice (patch 7) works by adding it to the rider's `applied_modifiers`. Checked against the analytic first-hit expectation: 7.76 vs 7.78 per turn |

[Attack roll]: https://bg3.wiki/wiki/Attack_roll
[Critical hit]: https://bg3.wiki/wiki/Critical_hit
[Advantage]: https://bg3.wiki/wiki/Advantage
[Halfling Luck]: https://bg3.wiki/wiki/Halfling_Luck
[GWF]: https://bg3.wiki/wiki/Great_Weapon_Fighting
[Savage Attacker]: https://bg3.wiki/wiki/Savage_Attacker
[Two-Weapon Fighting]: https://bg3.wiki/wiki/Two-Weapon_Fighting
[Resistance]: https://bg3.wiki/wiki/Resistance
[Eldritch Blast]: https://bg3.wiki/wiki/Eldritch_Blast
[Scorching Ray]: https://bg3.wiki/wiki/Scorching_Ray
[Damage types]: https://bg3.wiki/wiki/Damage_types
[Damage mechanics]: https://bg3.wiki/wiki/Damage_mechanics

## Saving throws (S11a: engine and API; S11s: statistics; `domain/saves.py`, `engine/saves.py`)

Sources accessed 2026-11-11. The UI sends save steps from S11c (custom saving-throw spells; see "Spells").

| Mechanic | Engine and API behavior | Class | Status |
|---|---|---|---|
| The target rolls d20 + its bonus for the save's ability; meeting the DC succeeds | `save_succeeds`; `SaveBonuses` per ability, given by the request (`target_saves`) | BG3-confirmed ([Saving throw]: "a success if it equals or exceeds that number") | Matches |
| Natural 1s and 20s on saves don't automatically fail or succeed | No special case | BG3-confirmed ([Saving throw]) | Matches |
| Spell save DC = 8 + proficiency + spellcasting modifier | The request gives the DC (`SaveProfile.dc`, 1–50); the UI will compute it (S11c) | BG3-confirmed ([Saving throw]) | Client's job |
| A failure takes full damage. A success takes half (e.g. Fireball) or none | `SaveOnSuccess.HALF` or `NONE`. NONE rolls no damage dice | BG3-confirmed ([Saving throw], [Damage]) | Matches |
| Halving rounds down, once per damage type's total | `halve_on_save`: 5 fire + 3 cold saved is 2 + 1 | Project rule D17 (the wiki doesn't say; this is how resistance rounds) | Project rule |
| A save's half applies before resistance, vulnerability and immunity | `resolve_save`: 13 → 6 → 3 resisted, → 12 vulnerable. The order only matters with vulnerability, by at most 1 per hit | Project rule D17 (product owner, 2026-11-11; the wiki doesn't say) | Project rule |
| Saves never crit | Damage dice roll once | BG3: a crit is a natural 20 "on an attack roll" ([Damage]) | Matches |
| Once-per-turn riders (Sneak Attack) don't apply to saves, and a failed save isn't a hit | A save step has no riders; `had_hit` and conditions look at attacks only | BG3-confirmed for Sneak Attack (it needs an attack); project rule for conditions | Matches |
| The target's advantage, disadvantage and Halfling Luck on its save | `SaveProfile.spec`, per save step | BG3: Halfling Luck covers saving throws ([Halfling Luck]); where advantage comes from is up to the client | Engine and API |
| Target save bonuses default to +0 | `SaveBonuses()` | Project rule D17 | Project rule |
| Statistics, kept apart (S11s): the hit, crit, miss and nat-1 rates count attack rolls only, and are null without any. `failed_save_rate` (saves failed out of saves made) and `mean_damage_per_save` (damage taken from saves, after halving and defenses, per save) are null without saves. Damage statistics and the breakdown include both | `TurnStats`, `TurnMetricsResponse` | Project rule D17 (product owner, 2026-11-29: "keep save statistics as separate") | Engine, API and UI (S11d): a "Saving throws" tile group; empty attack rates show "–", and their chart tabs are disabled. Saves have no chart tab: they don't depend on AC |

[Damage]: https://bg3.wiki/wiki/Damage

## Spells (S9a: cantrips with attack rolls; S9g: one generic shape; S9c: custom spell attacks; S9b: leveled spells; S11b: save spells; S10: Hex and Hunter's Mark; `frontend/src/features/build/spells.ts`, `compile.ts`)

Sources accessed 2026-11-09 (cantrips) and 2026-11-29 (leveled spells). The engine has no spell concept: a cast compiles to
an ordinary attack step, and Eldritch Blast's beams use `attack_count` (S8).

Every spell is data in one shape (S9g): its level (0 for a cantrip), base
rolls (dice, die, attack rolls), what each growth step adds (`{dice,
attackRolls}`: a cantrip tier, or a slot above the spell's level), damage
type variants, whether Agonising Blast applies, and display fields. `spellAttackAt` resolves an entry at a character
level into a `SpellAttack` in plain numbers, and `compileSpellAttack` compiles
that with no rule depending on which spell it is.

| Mechanic | UI and engine behavior | Class | Status |
|---|---|---|---|
| Spell attack roll = d20 + spellcasting modifier + proficiency | `compileSpellAttack`, `spellAttack` | BG3-confirmed ([Spellcasting ability]) | Matches |
| One spellcasting ability per character (INT, WIS or CHA), Intelligence by default | `Character.spellcastingAbility` | BG3 ties the ability to the class, and uses Intelligence for custom characters without one ([Saving throw]). One choice per character is a project rule; it covers multiclass characters casting from one class | Project rule |
| Cantrips: Fire Bolt 1d10 fire, Ray of Frost 1d8 cold, Bone Chill 1d8 necrotic (ranged, 18 m); Shocking Grasp 1d8 lightning (melee, 1.5 m); Thorn Whip 1d6 piercing (melee spell attack, 9 m); Eldritch Blast 1d10 force per beam (18 m). Each costs an action | `SPELLS`, pinned by `spells.test.ts` | BG3-confirmed ([Fire Bolt], [Ray of Frost], [Bone Chill], [Shocking Grasp], [Thorn Whip], [Eldritch Blast]) | Matches |
| Cantrips gain a die at **character** level 5 and 10. Eldritch Blast gains a beam instead (2 at 5, 3 at 10), each with its own attack roll | `cantripTier`; `perCantripTier` is `{dice: 1}`, or `{attackRolls: 1}` for Eldritch Blast; `spellAttackAt` | BG3-confirmed ([Fire Bolt]: character level, not class level; [Eldritch Blast]) | Matches |
| Leveled spells (S9b): Guiding Bolt 4d6 radiant (level 1, 18 m); Chromatic Orb 3d8 thunder, or 2d8 acid, cold, fire, lightning or poison (level 1, 18 m); Inflict Wounds 3d10 necrotic (level 1, melee spell attack, 1.5 m); Scorching Ray three rays of 2d6 fire, each its own ranged spell attack (level 2, 18 m). Each costs an action and a slot | `SPELLS`, pinned by `spells.test.ts`; Chromatic Orb's types are `variants`, each with its own base dice | BG3-confirmed ([Guiding Bolt], [Chromatic Orb], [Inflict Wounds], [Scorching Ray]) | Matches |
| Upcasting: +1d6 (Guiding Bolt), +1d8 (Chromatic Orb), +1d10 (Inflict Wounds) per slot above the spell's level; Scorching Ray +1 ray per slot above 2nd. Slots run from 1 to 6 | `growth` per slot; the card's "Spell slot" picks one (the spell's level by default); `spellAttackAt` rejects a slot out of range | BG3-confirmed (each spell's page; [Spells] slot table) | Matches |
| Which slot a build can cast: a full caster gets level-N slots at character level 2N−1 | No limit: a card picks any slot from the spell's level to 6, and hints when it's above `fullCasterMaxSlot` (non-blocking). Slots aren't spent (D15) | BG3-confirmed for full casters ([Spells]); Pact Magic and multiclassing differ, so it's a hint only. Project rule | Hint |
| Guiding Bolt and Chromatic Orb are ranged spell attacks | "Ranged spell attack" chip (display only) | The wiki says "Attack Roll" without a type; **confirmed by the product owner, 2026-11-29** | Matches |
| Not modeled: Guiding Bolt's advantage on the next attack against the target; Chromatic Orb's surface (the 2d8 types) | The cards say so | | Not modeled |
| Save spells (S11b): Sacred Flame 1d8 radiant, DEX save, no damage on a success (cantrip); Toll the Dead 1d12 necrotic, or 1d8 against a target at full health, WIS save, no damage on a success (cantrip); Fireball 8d6 fire, DEX save, half on a success (level 3, +1d6 per slot above 3rd). All 18 m, an action each | `SPELLS` entries with `save` (and Toll the Dead's `fullHealthDie`); `spellSaveAt` → the same save step as a custom save spell, against the spell save DC; the cantrips gain a die at character level 5 and 10 | BG3-confirmed ([Sacred Flame], [Toll the Dead], [Fireball]) | Matches |
| Toll the Dead's die depends on the target's health | Target panel: "The target is already hurt" (on by default: d12s; off: d8s). It's part of the scenario, so A and B face the same target; the run line and report name it when the turn casts Toll the Dead | The wiki: d12, or d8 "if the target is at full health" (BG3 tests ≤ 99% HP). On by default is a project rule (the wiki's main case) | Project rule |
| Fireball hits everything in a 4 m radius | One target is simulated; the card says so | BG3-confirmed ([Fireball]); single target is a project rule | Partial |
| Hex (S10): +1d6 necrotic "only triggered by hitting the target with a successful Attack Roll": melee and ranged weapon attacks, and spell attacks, each Eldritch Blast beam and Scorching Ray ray. Not saves | Turn: "Mark on the target" = Hex adds a `Hex` damage component to every attack-roll step (weapon, cantrip, leveled or custom spell attack), so each roll of a multi-roll step gets it | BG3-confirmed ([Hex]). Not ranged-only | Matches |
| Hunter's Mark (S10): +1d6 on every weapon hit, melee or ranged, of the weapon's damage type; not spells or unarmed | "Mark on the target" = Hunter's Mark adds a component of the weapon's base type to weapon steps only | BG3-confirmed ([Hunter's Mark]). Not ranged-only | Matches |
| Hex and Hunter's Mark: one at a time, already on the target, crits and dice modifiers | One choice (both need concentration). It was cast on an earlier turn, so no bonus action is spent this turn; casting it mid-turn isn't modeled. Its die doubles on a crit, and takes the weapon attack's GWF and Savage Attacker, like extra weapon damage. It's part of the attack's damage instance for resistances | Project rules; crit doubling and dice modifiers are inferred (the wiki doesn't say) | Project rule |
| Agonising Blast: Eldritch Blast adds the Charisma modifier, unless negative, to each beam | A flat component on the step of any spell flagged `agonisingBlast` (only Eldritch Blast is), so every beam gets it | BG3-confirmed ([Agonising Blast]) | Matches |
| Crits double spell damage dice, as for weapons | The engine's crit rule | BG3-confirmed ([Critical hit]) | Matches |
| Improved Critical Hit (Champion) lowers spell attacks' crit threshold too | `crit_min` starts from `critThreshold` | BG3-inferred: the wiki says "while attacking", with no weapon-only limit. **Product owner decision, 2026-11-09** | Applied |
| Spell Sniper: spell attacks crit one lower, and it stacks | `spellCritThreshold` | BG3-confirmed ([Spell Sniper]) | Matches |
| Bless, advantage and disadvantage, and Halfling Luck apply to spell attack rolls | Same components and spec as weapons | BG3-confirmed for Bless ("attack rolls", [Bless]); Halfling Luck rerolls any attack roll's natural 1 | Matches |
| Weapon-only features don't apply to spells: Sneak Attack, GWF, Savage Attacker, GWM and Sharpshooter All In, Archery, Duelling, enchantment, extra weapon damage | `compileSpellAttack` adds none of them; tested | BG3-confirmed: each feature's text is about weapon attacks | Matches |
| A cast takes a whole action. Extra Attack only extends the Attack action, for weapon and unarmed attacks | A cast costs attacks-per-action units in the compiled budget. That is exact: `m + a·c ≤ a·A ⟺ ⌈m/a⌉ + c ≤ A` | BG3-confirmed ([Extra Attack]) | Exact |
| Spell slots | Not spent: a cast picks a slot for its damage only | Project rule D15 | n/a |
| Custom spell attack: the user types the name, damage dice (1–20 of d4–d12), damage type and attack rolls (1–10). It rolls exactly that, with the same spell attack roll, crit threshold, Bless, roll mode and spell bonuses from gear (S12) as catalog spells. It doesn't grow with level, and Agonising Blast doesn't apply | `CustomSpell`, `customSpellAttack`, `castSpellAttack`; a blank name compiles as "Custom spell" | Project rule (product owner, 2026-11-11, D16). Agonising Blast is for Eldritch Blast only (BG3-confirmed, [Agonising Blast]); a custom copy of Eldritch Blast doesn't get it | Project rule |
| Custom saving-throw spell (S11c): the user types the name, damage dice (1–20 of d4–d12), damage type, the save's ability and what a success does (half or no damage). It forces a save against the spell save DC, takes a whole action, and has no roll mode, crit, Bless, Agonising Blast or Sneak Attack. The target rolls normally | `CustomSave`, `customSpellSave`, `compileSpellSave` | Project rule (product owner, 2026-11-11 and 2026-11-29). Advantage on saves comes from the target in BG3 (e.g. Magic Resistance), so it isn't on the cast; the target's advantage, disadvantage and Halfling Luck on saves aren't in the UI yet | Project rule |
| Spell save DC = 8 + proficiency + spellcasting modifier | `spellSaveDc`; shown under Spellcasting, on save cards and in the report | BG3-confirmed ([Saving throw]) | Matches |
| The target's save bonuses: one whole bonus per ability (−10 to +30), +0 by default, sent as `target_saves` with every run and sweep | Target panel, "Saving throws"; `compileSaves`; a change reruns A | Project rule D17 | Project rule |
| Not modeled: Produce Flame (the wiki doesn't say whether its throw is an attack roll); Shocking Grasp's advantage against metal armour (the card says so, and the user sets Advantage); Ray of Frost's double damage on a Wet target | | | Not modeled |

[Spellcasting ability]: https://bg3.wiki/wiki/Spellcasting_ability
[Guiding Bolt]: https://bg3.wiki/wiki/Guiding_Bolt
[Chromatic Orb]: https://bg3.wiki/wiki/Chromatic_Orb
[Inflict Wounds]: https://bg3.wiki/wiki/Inflict_Wounds
[Sacred Flame]: https://bg3.wiki/wiki/Sacred_Flame
[Toll the Dead]: https://bg3.wiki/wiki/Toll_the_Dead
[Fireball]: https://bg3.wiki/wiki/Fireball
[Hex]: https://bg3.wiki/wiki/Hex
[Hunter's Mark]: https://bg3.wiki/wiki/Hunter%27s_Mark
[Spells]: https://bg3.wiki/wiki/Spells
[Saving throw]: https://bg3.wiki/wiki/Saving_throw
[Fire Bolt]: https://bg3.wiki/wiki/Fire_Bolt
[Ray of Frost]: https://bg3.wiki/wiki/Ray_of_Frost
[Bone Chill]: https://bg3.wiki/wiki/Bone_Chill
[Shocking Grasp]: https://bg3.wiki/wiki/Shocking_Grasp
[Thorn Whip]: https://bg3.wiki/wiki/Thorn_Whip
[Agonising Blast]: https://bg3.wiki/wiki/Agonising_Blast
[Spell Sniper]: https://bg3.wiki/wiki/Spell_Sniper

## UI build rules (`frontend/src/features/build/compile.ts`)

The UI compiles a character into a turn plan. Sources were accessed
2026-11-08 (BG3 patch 8 era).

| Rule | UI behavior | Class |
|---|---|---|
| Six ability scores (STR, DEX, CON, INT, WIS, CHA), each 8–30. Modifier = floor((score − 10) / 2). Weapon attacks use only STR or DEX; the other four are stored for later features (spells, saves) and don't change damage | `rules.ts`, `validate.ts` | Tabletop formula; BG3 shows the same modifiers. The minimum of 8 is a project rule, confirmed by the product owner on 2026-11-08. It also keeps weapon damage ≥ 0, because the engine doesn't clamp negative damage |
| Proficiency bonus by **total** character level: +2 (1–4), +3 (5–8), +4 (9–12) | `proficiencyBonus` | BG3-confirmed ([Proficiency bonus]); +4 at 10–12 is implied |
| Proficient with every weapon | No toggle | Project rule, confirmed by the product owner on 2026-11-08 |
| Weapon stats: dice, damage type, finesse, light, two-handed, versatile die | `weapons.ts` catalog (31 base weapons) | BG3-confirmed ([Weapons]) |
| Attack ability: ranged uses DEX, finesse the higher of STR and DEX, others STR. Damage uses the same modifier | `attackAbility` | BG3-confirmed ([Attack roll], [Weapons]) |
| Enchantment +N adds to attack and damage rolls | `Weapon enchantment` components | BG3-confirmed ([Enchantment]) |
| Versatile weapons use their two-handed die when the off hand is empty (no weapon, no shield) | `twoHandedGrip` | BG3-confirmed for GWF ("when off-hand is empty", [GWF]). The general rule is inferred |
| Off-hand attack: costs a bonus action. Its **attack roll** is a normal one: ability modifier, full proficiency bonus and enchantment. Its **damage** adds no ability modifier unless the Two-Weapon Fighting style is taken, and a negative modifier is dropped too | `compileAttack`; pinned by `compile.test.ts` | Damage: BG3-confirmed ([Off-hand attack] note: "only the weapon die is applied to off-hand attack damage"; [Dual wielding], [Fighting Style]). Attack roll: community-documented. A bg3.wiki [talk page][Off-hand talk] report (Aug 2026) says the combat log adds the ability modifier to off-hand attack rolls. An older, ambiguous note there that mentioned only the weapon die and proficiency was then clarified to mean damage. Dropping a negative modifier is a project rule, confirmed by the product owner on 2026-11-08; tabletop 5e would apply it |
| Dual-wielding needs Light weapons in both hands, unless the Dual Wielder feat is taken. Two-handed weapons can't be dual-wielded | `validate.ts` | BG3-confirmed ([Dual wielding]) |
| The 5e rule that the off-hand attack must follow an Attack action | Not enforced | Unknown in BG3 |
| Archery: +2 to hit with ranged weapons | | BG3-confirmed ([Fighting Style]) |
| Duelling: +2 damage with a melee weapon that isn't Two-Handed, with no weapon in the other hand (a shield is fine), main-hand attacks only | | BG3-confirmed ([Duelling]). Since patch 8, versatile weapons qualify. Whether they also keep the two-handed die is **unknown**; the UI allows both |
| Great Weapon Fighting: rerolls 1s and 2s once, on every damage die of attacks with a Two-Handed melee weapon or a versatile weapon held in both hands. It also covers extra damage dice | `great_weapon_fighting` modifier | BG3-confirmed ([GWF]). For Sneak Attack dice it's unknown, but moot: no finesse weapon is Two-Handed or Versatile |
| Savage Attacker: every damage die of **melee** weapon attacks, including extra damage and Sneak Attack dice, after GWF | `savage_attacker` modifier | BG3-confirmed for weapon and Sneak Attack dice ([Savage Attacker], patch 7). The wiki implies extra weapon damage is covered |
| Great Weapon Master "All In": −5 to hit, +10 damage with a Two-Handed weapon, or a versatile one in both hands. Sharpshooter "All In": the same with ranged weapons. Both are on whenever the feat is ticked | Flat components | BG3-confirmed ([Great Weapon Master], [Sharpshooter]). Always using All In is a project rule, confirmed by the product owner on 2026-11-08 |
| Bless: +1d4 to attack rolls | `Bless` dice component | BG3-confirmed ([Bless]) |
| Bonuses from gear and effects (S12), in two groups for the whole build, each a list of rows. **Weapon attacks:** attack roll bonuses, on every weapon attack with either hand; extra damage on a hit, with the attack's dice modifiers (GWF, Savage Attacker), like a weapon's own extra damage. **Spells:** attack roll bonuses on every spell attack roll; extra damage on each spell attack roll that hits (each Eldritch Blast beam), with no dice modifiers; spell save DC bonuses for save spells. Spell extra damage doesn't reach save spells | `Build.bonuses`; `gearAttackBonus`, `gearDamage` and `spellSaveDc` in `compile.ts`; edited in `BonusesPanel`. Each row is its own source under its name; an unnamed row is e.g. "Bonus fire damage (spells)" or "Spell attack bonus". Rows with the same source add up | The bonuses are numbers the player types, so they hold no BG3 rule. Arcane Acuity, the example: "+1 bonus to its spell Attack Rolls and spell Difficulty Class for each remaining turn", up to 10 turns ([Arcane Acuity], accessed 2026-12-07). Applying a group to every attack, and extra spell damage per hit and not on saves, are project rules (the agent's design, delegated by the product owner, 2026-12-07) |
| A bonus row (S12) is 0–20 dice of d4, d6, d8, d10, d12 or d20, plus a flat 0–20, with an optional name of up to 60 characters; a save DC row is a flat 0–20. Each list holds at most 10 rows. A row that adds nothing (0 dice, 0 flat) is left out. Extra damage dice take the attack's dice modifiers and double on a crit; the flat part is added once and takes none. This holds for a weapon's own extra damage too | `BonusRoll`, `extraDamageComponent`, `isEmptyRoll` | The crit rule is BG3-confirmed ([Critical hit]; see "Damage"). The dice, the ranges, the row cap and the names are project rules (product owner, 2026-12-07: typed amounts, dice from d4 to d20, optional names) |
| Fast Hands: an extra bonus action. Action Surge: an extra action | Budget | BG3-confirmed ([Fast Hands]) |
| Crit range: from a natural 20 down to 10–20. 19–20 is named for Improved Critical Hit (Champion 3); lower options name the total ("17–20: lowered by 3"). Spell Sniper lowers spells one more, so 9 at the lowest | `crit_min`; `MIN_CRIT_THRESHOLD`, `CRIT_THRESHOLDS` and `critLabel` | BG3-confirmed that effects stack, with no stated floor ([Critical hit]: "Multiple sources of this effect stack, allowing the critical hit threshold to go lower than 19"; most are −1, A Most Bloody Inheritance −2, Fierce Perilous Stakes −5; [Improved Critical Hit]; accessed 2026-12-07). The floor of 10 is a project rule (product owner, 2026-12-07, from the first Reddit feedback). The API accepts 1–20 |
| Sneak Attack: Nd6 by rogue level (1d6 at 1–2, up to 6d6 at 11–12). Needs a finesse or ranged weapon, no disadvantage, and either advantage or an ally next to the target. The damage type is the **main-hand** weapon's, even on off-hand attacks | `sneakAttackStatus`; the rider is attached to every eligible attack and spent on the first hit (D6). `firstSneakAttackId` labels the cards: the first eligible attack shows "on a hit", and later ones "if not used yet" | BG3-confirmed ([Sneak Attack], [Rogue]). "Ally next to the target" is a scenario toggle, on by default (project rule, confirmed by the product owner on 2026-11-08). **Off-hand attacks can carry it** (reviewed with the product owner, 2026-11-08). BG3's post-hit Sneak Attack reaction fires on any finesse hit, and bg3.wiki describes off-hand Sneak Attacks using the main-hand damage type. Only the hotbar Sneak Attack *action* is main-hand ([Fextralife Sneak Attack]) |
| Target resistances: each damage type can be Resistant, Vulnerable or Immune, one per type. Sent as `target_defenses`, the same at every charted AC and for A's rerun | `Scenario.defenses`, `compileDefenses`; edited in `TargetPanel` | The rules are BG3-confirmed (see "Damage"). One per type is a project rule: BG3 lets resistance and vulnerability cancel, which the UI shows as no row at all |
| Target AC from 1 to 36 | `MIN_TARGET_AC`, `MAX_TARGET_AC` in `rules.ts` | Project rule (the product owner's BG3 maximum, 2026-11-08). We couldn't confirm 36 as a hard cap in BG3 sources. The API accepts AC 1–40 |

[Sneak Attack]: https://bg3.wiki/wiki/Sneak_Attack_(Melee)
[Fextralife Sneak Attack]: https://baldursgate3.wiki.fextralife.com/Sneak+Attack
[Off-hand attack]: https://bg3.wiki/wiki/Off-Hand_Attack_(Melee)
[Off-hand talk]: https://bg3.wiki/wiki/Talk:Off-Hand_Attack_(Melee)
[Proficiency bonus]: https://bg3.wiki/wiki/Proficiency_bonus
[Weapons]: https://bg3.wiki/wiki/Weapons
[Enchantment]: https://bg3.wiki/wiki/Enchantment
[Arcane Acuity]: https://bg3.wiki/wiki/Arcane_Acuity
[Dual wielding]: https://bg3.wiki/wiki/Dual_wielding
[Fighting Style]: https://bg3.wiki/wiki/Fighting_Style
[Duelling]: https://bg3.wiki/wiki/Dueling
[Great Weapon Master]: https://bg3.wiki/wiki/Great_Weapon_Master
[Sharpshooter]: https://bg3.wiki/wiki/Sharpshooter
[Bless]: https://bg3.wiki/wiki/Bless
[Fast Hands]: https://bg3.wiki/wiki/Fast_Hands
[Improved Critical Hit]: https://bg3.wiki/wiki/Improved_Critical_Hit
[Extra Attack]: https://bg3.wiki/wiki/Extra_Attack
[Rogue]: https://bg3.wiki/wiki/Rogue
