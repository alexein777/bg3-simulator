# C1: CI

**Status:** done (2026-12-06) · **Size:** S · **Depends on:** nothing. It
runs once the repository is on GitHub.

## Goal

Every push and pull request runs the full checks automatically:
- backend lint, format, strict types and tests with the coverage gate;
- the frontend type check, tests and production build.

## Why

The product owner asked for it before pushing to GitHub (2026-12-06): "a
simple CI with automated tests, ruff lint + format checks, and mypy type
checks". It was planned inside L3; it's split out here because it doesn't
need the containers.

## Scope

- **In:** `.github/workflows/ci.yml`, and the README section.
- **Out:**
  - building images and the smoke test against compose (L3);
  - deploying (L5);
  - branch protection (a GitHub setting the product owner turns on after the
    first green run, if wanted).

## Design

Two parallel jobs on `ubuntu-latest`. A newer push to the same branch cancels
the older run. The token is read-only.

- **backend:**
  - `astral-sh/setup-uv` (with cache), Python 3.12;
  - `uv sync --locked --extra dev`;
  - ruff check, ruff format check, mypy, pytest with coverage. The 95% gate is
    `fail_under` in `pyproject.toml`.
- **frontend:**
  - `actions/setup-node` with Node 22 (npm cache keyed by
    `frontend/package-lock.json`);
  - `npm ci`;
  - the type check, vitest, and the production build.

## Acceptance criteria

1. The backend steps pass from the lockfile in a fresh environment.
2. The frontend steps pass from a clean copy of the tracked files.
3. The workflow file is valid YAML with both jobs.
4. The first run on GitHub is green. Checked after the product owner's push.

## Evidence (2026-12-06)

1. **Backend:** `UV_PROJECT_ENVIRONMENT=<scratch> uv sync --locked --extra
   dev`, then each CI step:
   - ruff: no issues; format: 119 files formatted;
   - mypy: no issues in 101 files;
   - pytest: 433 passed, 100% coverage.
2. **Frontend:** in a scratch copy of the tracked `frontend/` files:
   - `npm ci` (177 packages);
   - `tsc -b`, vitest 444/444, and `vite build` all pass.
3. The workflow parses as YAML (jobs `backend` and `frontend`). A schema check
   with a downloaded validator wasn't allowed in this environment, so the
   first GitHub run is the final check (criterion 4).
