# L3: Packaging and CI

**Status:** planned · **Size:** M · **Depends on:** L1. For CI to run, the
repository must be on GitHub (D18.4); pushing is the product owner's call.

## Goal

One command builds and runs the whole site (the API, the built app, and an
HTTPS reverse proxy) the same way on a laptop and on the server, and every
push runs the tests.

## Why

Today the API runs from a virtualenv with `uvicorn --reload`, and the app with
Vite's dev server (README). Neither is fit to serve the public. There's no
CI, so a broken commit is only caught locally.

## Scope

- **In:**
  - container images;
  - a compose file;
  - the reverse proxy;
  - production environment settings;
  - a smoke test;
  - a CI workflow;
  - the deploy runbook.
- **Out:**
  - buying or configuring the real server and domain (L5);
  - public text (L4).

## Design

- **API image** (`deploy/api.Dockerfile`):
  - `python:3.12-slim`, the package installed from the lockfile (non-editable);
  - a non-root user;
  - `uvicorn bg3sim.api.app:app --host 0.0.0.0 --port 8000 --proxy-headers`;
  - **one uvicorn process:** the sweep pool, the L1 gate and rate limit and
    the L2 cache all live in it. Parallelism comes from `BG3SIM_WORKERS`.
- **App build:**
  - a Node stage runs `npm ci && npm run build`, with `VITE_API_BASE_URL`
    empty, so the app calls its own origin (`/api/...`, `/health`);
  - the static files are copied into the proxy image.
- **Proxy** (`deploy/Caddyfile`, Caddy 2):
  - automatic HTTPS (Let's Encrypt);
  - serves the app, and sends `/api/*` and `/health` to the API;
  - compression;
  - long cache headers for hashed assets, and none for `index.html`;
  - security headers (`Content-Security-Policy` for self only,
    `X-Content-Type-Options`, `Referrer-Policy`);
  - a 60 s upstream timeout.
- **Compose** (`deploy/compose.yml`):
  - `proxy` and `api`; only the proxy publishes ports 80 and 443;
  - `restart: unless-stopped`;
  - settings in a `.env` file (domain, limits, workers, `BG3SIM_CORS_ORIGINS`
    set to the domain, and `BG3SIM_TRUSTED_PROXIES` set to the proxy);
  - a local profile serves `http://localhost` without certificates.
- **Smoke test** (`scripts/smoke_test.py`, run against any base URL):
  - `/health` is ok;
  - the Rogue example's fixture request returns its pinned total, 162,088.
    The same deterministic number the contract test pins, so a wrong build
    is caught at once;
  - a sweep returns 12 rows;
  - `index.html` is served.
- **CI** (`.github/workflows/ci.yml`):
  - **backend:** ruff check and format check, mypy strict, pytest with
    coverage;
  - **frontend:** `tsc -b`, vitest, `vite build`;
  - **packaging:** build both images and run the smoke test against
    `compose up`;
  - on push and pull request.
- **Runbook** (`docs/operations/deploy.md`, created in this slice):
  - preparing a fresh server (updates, firewall 22/80/443, a deploy user, SSH
    keys only);
  - DNS;
  - first deploy;
  - updating (pull, `compose up -d --build`, smoke test);
  - rollback (the previous image tag);
  - logs and disk.

## Acceptance criteria

1. `docker compose -f deploy/compose.yml --profile local up` serves the app
   at `http://localhost`, and the smoke test passes against it.
2. The API container runs as non-root, has a single uvicorn process, and
   honours every `BG3SIM_*` setting.
3. The production app build calls only its own origin (checked in the built
   files: no `localhost:8000`).
4. The proxy sends the headers listed above (a smoke-test check).
5. CI passes on a branch, with every job green. If the repo isn't on GitHub
   yet, the workflow is validated locally with `act`, or reviewed and
   committed for the first push.
6. The runbook was followed from scratch on a local VM or container host, and
   any gaps fixed.

## Open questions

- **D18.4:** is the repository going public? CI works either way. Private
  repositories get free CI minutes, enough for this project.
