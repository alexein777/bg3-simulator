# Current slice

**S3: Halfling Luck fidelity** (approved under D3, 2026-11-07)

**Status:** `verified` and committed on branch `feature/halfling-luck`, which
is stacked on `feature/clean-baseline`. Neither branch is merged into `master`
yet; merging is pending the product owner's choice.

## Goal

With Halfling Luck, every d20 that shows a natural 1 is rerolled once and the
new result is kept, for normal, advantage, and disadvantage rolls. This matches
BG3 patch 6 onward.

## Evidence (bg3.wiki, Halfling Luck)

- The text: from patch 6, with advantage, one 1 is rerolled, and if both dice
  show 1, both are rerolled.
- The "Chances of succeeding" table matches independent per-die rerolls
  exactly. A test enumerates every dice sequence and compares the engine's
  exact chances with 11 table entries.

| Target | Old rule (first die only) | New rule = wiki |
|---|---|---|
| 3, advantage | 99.45% | 99.7% |
| 3, disadvantage | 85.05% | 89.3% |
| 10, advantage | 80.99% | 82.15% |
| 10, disadvantage | 31.76% | 33.35% |

## Acceptance criteria

1. Scripted-dice tests cover every mode, including the second die's 1 under
   disadvantage. Met.
2. Exact chances equal the wiki table. Met. Before the fix the test failed in
   8 of 11 cases; the normal-roll cases already matched.
3. Rolls without Halfling Luck are unchanged. Met, including the scripted
   cases and the golden snapshot.
4. Seeded results change only for plans with Halfling Luck. Met. In the golden
   snapshot, rogue, fighter, the conditional plan, and both sweeps are
   identical, while the two luck plans changed. One regression pin was updated
   (combo total 12687 → 12625).
5. Docs and all gates are green. Met:
   - 248 tests, 100% coverage
   - ruff clean
   - mypy clean
   - the commit passes on its own in a worktree

## Immediate next action

Get the product owner's choice on integrating the branches into `master`. Then
start S4 (Sneak Attack as a once-per-turn rider), which needs policy D6
confirmed.
