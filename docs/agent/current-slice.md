# Current slice

**D-restructure: the docs restructure and the launch roadmap**

**Status:** `verified` (2026-12-06). The commit follows this file.

**Goal:** no Markdown file sits in the `docs/` root. The roadmap is written
out in full, including the public launch track, and each upcoming slice has
its own plan file.

Product owner, 2026-12-06: "Create and write the entire roadmap in docs/.
Also, restructure docs/ so it doesn't contain .md files in its root … put a
project roadmap plan where you see fit, and additionally … docs/slices where
you can create .md files with plan for next steps".

## What moved where

| Before | After |
|---|---|
| `docs/architecture.md` | `docs/architecture/architecture.md` |
| `docs/base_project_structure.md` | `docs/architecture/base_project_structure.md` |
| `docs/conceptual_graph.md` | `docs/architecture/conceptual_graph.md` |
| `docs/mechanics.md` | `docs/rules/mechanics.md` |
| `docs/agent/roadmap.md`, completed milestones and fixed issues | `docs/roadmap/history.md` (moved with git, text unchanged) |
| `docs/agent/roadmap.md`, decisions and working agreement | `docs/roadmap/decisions.md`, plus D18 (open: the launch) and the do-not-touch list |
| `docs/agent/roadmap.md`, goal, backlog and known issues | `docs/roadmap/roadmap.md`, rewritten forward-looking: phases, the L1–L6 launch track, costs, backlog |
| (new) | `docs/slices/`: README (convention, template, index) and plans L1–L6 |
| `docs/agent/roadmap.md` | a short pointer to the new location, kept for tools that look for the old path |

`docs/project_structure_breakdown.md` is the product owner's untracked file,
and stays in the root untouched (working agreement). It's the one exception,
until the product owner says where it goes.

## Acceptance evidence (2026-12-06)

1. Apart from that file, `docs/` has no Markdown file in its root
   (`find docs -maxdepth 1 -name '*.md'`).
2. Every reference to the old paths is updated:
   - the README;
   - `architecture.md`;
   - code comments in 10 files: `compile.ts`, `rules.ts`, `spells.ts`,
     `simulation.py`, `saves.py` (domain and engine), `damage.py`,
     `defenses.py`, `resolution.py` and `rolls.py`;
   - the report's visible About text in `RunReport.tsx`.

   `git grep` finds no old path outside the original template, which shows
   the 2025 layout on purpose.
3. Every relative Markdown link under `docs/` and in the README resolves (a
   link-check script over all of them).
4. **Gates:**
   - vitest and `tsc -b` (one rendered report sentence changed);
   - ruff check and format, mypy, and pytest (docstrings changed).

## Immediate next action

L1 (request limits) when the product owner says go. D18 answers are needed
before L4's final text and before L5.
