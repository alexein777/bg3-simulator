# Slice plans

One file per planned slice: a small, independently checkable step that leaves
the app working. The order lives in
[`docs/roadmap/roadmap.md`](../roadmap/roadmap.md); this folder holds the
plans.

| Slice | Plan | Status |
|---|---|---|
| C1 | [CI](C1-ci.md) | done (2026-12-06) |
| L1 | [Request limits](L1-request-limits.md) | done (2026-12-06) |
| L1b | [Work caps](L1b-work-caps.md) | done (2026-12-07, `c126297`) |
| L2 | [Cost per click](L2-cost-per-click.md) | done (2026-12-06) |
| L3 | [Packaging and CI](L3-packaging-and-ci.md) | done (2026-12-06) |
| L4 | [Public pages](L4-public-pages.md) | done (2026-12-06, last commit `460f358`) |
| L5 | [Launch](L5-launch.md) | in progress: D18 answered, L5a (site links) done, domain bought; next the server |
| L6 | [Share links](L6-share-links.md) | planned |
| S12 | [Bonuses from gear and effects](S12-bonuses.md) | done (2026-12-07, `50575cf`; follow-up `71b2469`) |

Slices before these (R0, S1–S11, P1–P2, E1, R1, U1–U2) were planned in the
old single roadmap file. Their outcomes are in
[`docs/roadmap/history.md`](../roadmap/history.md).

## How a slice moves

1. **Planned:** its file here, written ahead, with what is known.
2. **In progress:** when it starts, the plan is checked against the code and
   updated. The working state (design details, evidence as it comes in) goes
   in [`docs/agent/current-slice.md`](../agent/current-slice.md).
3. **Done:** this file's status line gets the date and the commit. The
   roadmap marks it done, and `history.md` gets a short entry.

If a slice turns out too big, it's split here (L2a, L2b) before building, not
during.

## Template

```markdown
# <ID>: <title>

**Status:** planned | in progress | done (date, commit) · **Size:** S | M | L
· **Depends on:** <slices or decisions>

## Goal

One sentence: what a user or the product owner can do afterwards.

## Why

The problem, with evidence (code, measurements, decisions).

## Scope

- In: …
- Out: … (and where it goes instead)

## Design

How, at the level of files and behavior. Rules or numbers it relies on, with
sources.

## Acceptance criteria

Numbered, each checkable by a test, a measurement or a look in the browser.

## Open questions

What the product owner decides, with the recommendation.
```
