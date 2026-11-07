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
| Savage Attacker: each damage die is rolled twice and the higher kept, on every melee weapon attack. GWF applies first. Since patch 7 it also applies to Sneak Attack dice | `RollEachDieTwiceKeepHigher`, `engine/dice_modifiers.py:48`. Order follows the modifier sequence | BG3-confirmed ([Savage Attacker]). The wiki gives no once-per-turn limit | Matches if the user orders modifiers GWF then Savage. The notebook's description string says "once per turn", but its behavior (every attack) matches BG3 |
| Resistance / vulnerability / immunity | Not modeled. No target model exists beyond AC | n/a | Not modeled |

## Action economy and turn structure

| Mechanic | Engine behavior | Class | Status |
|---|---|---|---|
| One action and one bonus action per turn by default. The budget is configurable (for example Thief Fast Hands = 2 bonus actions, Action Surge = 2 actions) | `TurnBudgetSpec`, `domain/turns.py:120` | BG3-confirmed for the defaults. Extra resources are user-supplied | Matches |
| Off-hand attack costs a bonus action and adds no ability modifier to damage unless the Two-Weapon Fighting style is taken | User data (the notebook sets off-hand `flat_bonus` without DEX) | BG3-confirmed ([Two-Weapon Fighting]) | User supplies values |
| Attacks can't be free | `domain/turns.py:77` | Project rule | Enforced |
| Conditional steps (for example "if a hit landed") are optional, don't count toward required budget, and are skipped if unaffordable | `domain/validation.py:19`, `engine/turn.py:38-40` | Project rule | Enforced, but not exposed via the API |
| Extra Attack (two attacks per Attack action) | Not expressible directly. Approximate it with `actions=2` and two action-cost steps (numerically equivalent until combined with Action Surge) | BG3-confirmed mechanic | Gap (backlog) |

## Riders and once-per-turn effects

| Mechanic | BG3 facts | Engine | Status |
|---|---|---|---|
| Sneak Attack (melee) | Needs a finesse weapon (or ranged for the ranged variant). Triggers with advantage on the target, or with an ally within 1.5 m when you don't have disadvantage. Blocked by disadvantage. 1d6 at rogue level 1 and 2d6 at level 3, scaling to 6d6 at level 11. **Once per round**, refreshing after the rogue's turn ends. Usable as the action, or as a post-hit reaction after any finesse attack lands (no reaction resource cost). Has a crit variant ([Sneak Attack]) | `AttackProfile.once_per_turn_damage` (`domain/attacks.py:65`). It's added to the first attack that hits each turn among the attacks listing it (`engine/turn.py:65`). Its dice double on a crit, and it's attributed to its own source. Eligibility is decided by which attacks list it; the engine doesn't check finesse, advantage, adjacency, or disadvantage | **Supported in the engine (S4); API/UI pending (S5).** Project rule D6: the rider is used greedily on the first eligible hit, never held for a later crit, and only on the rogue's own turn. Savage Attacker on Sneak Attack dice (patch 7) works by adding it to the rider's `applied_modifiers`. Checked against the analytic first-hit expectation: 7.76 vs 7.78 per turn |

[Attack roll]: https://bg3.wiki/wiki/Attack_roll
[Critical hit]: https://bg3.wiki/wiki/Critical_hit
[Advantage]: https://bg3.wiki/wiki/Advantage
[Halfling Luck]: https://bg3.wiki/wiki/Halfling_Luck
[GWF]: https://bg3.wiki/wiki/Great_Weapon_Fighting
[Savage Attacker]: https://bg3.wiki/wiki/Savage_Attacker
[Two-Weapon Fighting]: https://bg3.wiki/wiki/Two-Weapon_Fighting
[Sneak Attack]: https://bg3.wiki/wiki/Sneak_Attack_(Melee)
