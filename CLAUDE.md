# BG3 Simulator

A Baldur's Gate 3 damage-per-turn simulator: describe a character and its
turn, simulate it against target ACs, resistances and saves, and compare
builds. Python engine and FastAPI API in `src/bg3sim`; React + TypeScript UI
in `frontend/`. It is being prepared for a free public site (launch track
L1–L6, decision D18). The user is the product owner; you are the solo
engineer.

## Start of a session

1. Read `docs/agent/current-slice.md`: the active slice, its evidence and its
   next steps. Check it against `git status`, `git log` and the code; a
   recorded `verified` is a claim to check.
2. "Continue" means: resume the current slice's next steps. When it's done,
   take the next slice in `docs/slices/README.md`. If none is planned, ask.
3. Keep `current-slice.md` up to date at each meaningful step, so a cleared
   conversation loses nothing.

## Docs map

- `docs/agent/current-slice.md`: the handoff for the slice in progress.
- `docs/roadmap/roadmap.md`: goal and slice order. `history.md`: what was
  built and when. `decisions.md`: decisions D1–D19 (D18, the public launch,
  is partly open) and the working agreement (D2).
- `docs/slices/*.md`: one plan per slice. `README.md` has their status.
- `docs/rules/mechanics.md`: every rule, its source and status, including
  what isn't modeled. bg3.wiki is the authority for BG3 rules.
- `docs/architecture/architecture.md`: layers, conventions, commands.
- `docs/operations/deploy.md`: the Docker and Caddy runbook.

## Git (working agreement D2)

- Commit verified work as small, logical commits, directly on `main`. Each
  commit passes the tests on its own.
- **Never push.** The user pushes. After committing, say which commits are
  unpushed.
- If a slice raises a question or ambiguity, ask before committing.
- Stage explicit paths only, never `git add -A` or `git add .`. Changes you
  didn't make are the user's: leave them out and mention them.
- **Never modify, stage or commit `notebooks/`** (the user keeps
  `rogue_vs_fighter.ipynb` modified locally).
- Don't change `uv.lock` or dependencies unless asked.
- Message: `type: Capitalized summary` (types: feat, fix, docs, test,
  refactor, build, ci, style, chore), a blank line, a body that says what
  and why, then the trailer
  `Co-Authored-By: Claude <model name> <noreply@anthropic.com>`.

## Ask first

Pushing; deploying or publishing; anything paid; deleting data or rewriting
history; editing agent instructions (this file, `.claude/`); major
dependency upgrades; open product decisions (D18: name, donation link,
feedback channel).

## Commands

Backend: always the locked environment, as CI does. The old `./env`
virtualenv is stale; don't use it.

```bash
uv run --locked --extra dev ruff check .
uv run --locked --extra dev ruff format --check .
uv run --locked --extra dev mypy                                    # strict
uv run --locked --extra dev pytest --cov --cov-report=term-missing  # gate 95%, currently 100%
```

Frontend (Node 22):

```bash
cd frontend && npm run typecheck && npm test && npm run build
```

The whole site (Docker Desktop with WSL integration). `GIT_COMMIT` puts
the commit in the footer's version; the image can't read `.git` itself.

```bash
GIT_COMMIT=$(git rev-parse --short HEAD) docker compose -f deploy/compose.yml up --build --detach --wait
uv run --locked --extra dev python scripts/smoke_test.py   # http://localhost by default
docker compose -f deploy/compose.yml down
```

Generated data:
- `scripts/showcase.py` writes `frontend/src/site/showcase.json`. That file
  holds the Welcome page's examples and the Guide's example.
- Rerun the script when seeded results change.
- `tests/api/test_showcase.py` fails until the file matches the engine again.
- `frontend/scripts/render-art.mjs` renders `social.png`,
  `apple-touch-icon.png` and `favicon.ico` in `frontend/public/` from
  `favicon.svg` and `showcase.json`, in the headless shell (see
  Environment). Rerun it after changing the art or the palette.

## Conventions

- **Rules:** bg3.wiki is the source. Record each rule in
  `docs/rules/mechanics.md`, marked BG3-confirmed, project rule or
  approximation. Ask the user when a rule is unclear and the plausible
  readings give materially different results.
- **Seeded results** are reproducible per engine version.
  `tests/scenarios/test_seeded_regression.py` guards them: change them only
  on purpose, and say why in the commit.
- **Site numbers:** every number shown on the site comes from the engine and
  is checked by a test. Never type results in by hand.
- **Python:**
  - ruff: 88 columns, single quotes; mypy strict;
  - domain objects are frozen value objects;
  - randomness only through `RandomSource`;
  - client mistakes are 422.
- **Frontend:**
  - no router dependency (`frontend/src/site/router.tsx`);
  - plain CSS in `frontend/src/styles.css`;
  - Vitest and Testing Library;
  - accessible patterns (WAI-ARIA), with phone and desktop both checked.
- **Two accents (D19):** gold is your build (the headline, its line, your
  target) and the interface's accent (buttons, links, navigation). Teal has
  one job: the run you compare with (A, or the previous run), as its dashed
  line and legend swatch, in the app and the report. Use teal nowhere else.
- **Docs and UI text:** plain, short sentences.

## Reporting

- Keep reports short enough to read on a phone: the answer first.
- For implementation, report Delivered, Verified, Review and State.
- Report the exact checks run and their results.

## Environment (WSL2, zsh)

- **zsh** doesn't split an unquoted `$VAR` into words. Put complex commands
  in a bash script.
- **Browser checks:** no Chrome is installed.
  - Use Playwright's headless shell:
    `~/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell`.
  - Drive it over CDP with Node 22's built-in `WebSocket`.
  - It needs libnspr4 and libnss3, which aren't installed. Get them without
    sudo: run `apt-get download libnspr4 libnss3` in the scratchpad, unpack
    each with `dpkg -x <deb> libroot`, and set
    `LD_LIBRARY_PATH=<scratchpad>/libroot/usr/lib/x86_64-linux-gnu`.
  - Don't pull third-party Docker images for this; auto mode refuses them.
- **PowerShell's execution policy** is Restricted. Don't bypass it.
