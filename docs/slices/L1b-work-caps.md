# L1b: Work caps

**Status:** done (2026-12-07, `c126297`; the 0-dice default `987f396`) ·
**Size:** M · **Depends on:** L1 (the caps), S12 (bonus rows)

## Goal

One request can't ask the server for unbounded work: the size of its body
and the cost of its turn are capped, with a message that says what to do.

## Why

- L1 caps turns per run and per chart, but not what one turn rolls. The API
  takes any number of steps, attack rolls, to-hit and damage parts, and dice
  (up to 1000 per part). A direct request could hold a worker for hours.
- The app bounds every input, but S12's bonus rows let it send heavy turns
  too: up to 22 attack rolls, each with dozens of parts.
- There's no cap on the body's size either, so a huge request is parsed
  before anything checks it.

## Measured (2026-12-07, this laptop, one process)

- A turn's time grows with what it rolls:
  - each attack roll or save: about 2.5 µs;
  - each to-hit or damage part, on every roll: about 1 µs, or about 4.5 µs
    when its dice take Great Weapon Fighting or Savage Attacker;
  - each die, on every roll: about 0.2 µs, or 0.7 µs with those modifiers.
- The examples cost 12–29 µs a turn. Heavy but real builds cost more: a
  Fighter 12 with Action Surge, Bless, Hunter's Mark, GWM and two bonuses,
  129 µs; two custom spells of 10 rolls of 20d12, 226 µs.
- Simple caps on counts (rolls, parts, dice) can't tell these apart from
  abuse: a part costs 1 to 5 µs, depending on its modifiers.

## Design

- **Turn cost** (`application/limits.py`): `TurnWork.of(plan)` counts, over
  every roll of a turn, the rolls, parts and dice, and which of them take
  dice modifiers. `cost` weighs them with the measured numbers above, in
  estimated µs a turn. It errs high: 1.0–1.5× the measured time.
- **The cap:** `RequestLimits.max_turn_cost`, default 500 (about twice the
  heaviest real build above), env `BG3SIM_MAX_TURN_COST`. Both `/turns` and
  `/sweep/ac` check it, as a 422 (L1's pattern):
  "This turn is too big to simulate: about 1.6 times what the server
  allows. It makes 2 attack rolls or saves, with 52 to-hit and damage parts
  and 802 dice in all. Remove some attacks, bonuses or dice."
- **Worst case at the cap:** a Precise run (100,000 turns) about 50 s of CPU,
  a chart (130,000 turns on two workers) about 35 s. Before L1b, unbounded.
- **Body size** (`api/body_limit.py`): an ASGI middleware reads the body up
  to `BG3SIM_MAX_BODY_BYTES` (default 128 KB) before the app parses it, and
  answers **413** with L1's error shape over it. A larger `Content-Length` is
  refused without reading. The app's largest request is 48 KB (every list
  full, every name and number at its most, 8 attacks); a test keeps it
  under 64 KB, so players get the clearer 422.
- **The app:** it shows the server's message, as for every 422. A check in
  the app before Run is out (a follow-up, if players hit the cap).
- **Also:** a new extra damage row starts at 0 dice (product owner,
  2026-12-07), like the flat amount.

## Acceptance criteria

1. Every example and fixture runs; a turn over the cap gets the 422 and its
   message on both routes; at the cap it runs.
2. A body over the cap gets a 413 with the error shape, with or without a
   `Content-Length`; a body at the cap is parsed.
3. Both settings read from the environment, and refuse bad values.
4. Backend: ruff, mypy and pytest at 100% coverage. Frontend: typecheck,
   tests, build.
5. In the browser, a turn over the cap shows the message after Run.
6. README, `.env.example`, `architecture.md`, roadmap and history updated.

## Outcome

- Both caps work on both routes. The examples estimate 16–31 a turn, under
  a sixteenth of the cap.
- Verified: ruff, mypy, pytest (523 passed, 100% coverage); frontend
  typecheck, 548 tests and the build. Headless Chromium on the compose
  site, at 390 px: a Champion Fighter with Action Surge and 20 rows of
  20d4 (about 1.6 times the cap) shows the message under Run; a new extra
  damage row reads 0 dice and 0 flat and leaves the card unchanged.
- Not done: a check in the app before Run. Add it if players hit the cap.
  Rerun the measurements on the real server at launch (L5), as L2 says;
  `BG3SIM_MAX_TURN_COST` can follow them.
