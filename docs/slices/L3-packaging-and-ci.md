# L3: Packaging and CI

**Status:** done (2026-12-06) · **Size:** M · **Depends on:** L1. For CI to run, the
repository must be on GitHub (D18.4); pushing is the product owner's call.

**Outcome:**
- **Built as designed:** two images, the compose file, the Caddyfile, the
  smoke test, the CI packaging job, and the runbook in
  [`docs/operations/deploy.md`](../operations/deploy.md).
- **Changed from the design:**
  - uvicorn runs with `--no-proxy-headers`. The API's own trusted-proxy
    check (L1) reads `X-Forwarded-For`, trusting only Caddy's fixed address;
  - no `local` profile: `SITE_ADDRESS` defaults to `:80` (plain HTTP), and a
    domain turns on HTTPS;
  - `BG3SIM_CORS_ORIGINS` isn't set: the app and the API share one origin
    behind Caddy, so CORS never applies;
  - Caddy writes an access log, so the server can show which addresses it
    sees, and L5 can count 429s and 503s;
  - criterion 3: the empty API base leaves `localhost:8000` in the bundle
    as an unreachable fallback. Checked instead in a real browser: every
    request goes to the site's own origin.
- **Found:** Docker forwards IPv6 through its proxy, so IPv6 visitors could
  all arrive as the network gateway and share one rate limit. The runbook
  and L5 now add the AAAA record only after checking.
- **Left for later:**
  - criterion 5 waits for the first CI run after the push;
  - criterion 6's server half (a fresh server) is L5's step 2. The laptop
    half was followed as written.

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
- **CI:** the checks already run in `.github/workflows/ci.yml` ([C1](C1-ci.md)).
  This slice adds a **packaging** job: build both images, and run the smoke
  test against `compose up`.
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
5. The packaging job passes in CI, next to C1's jobs.
6. The runbook was followed from scratch on a local VM or container host, and
   any gaps fixed.

## Open questions

- **D18.4:** is the repository going public? CI works either way. Private
  repositories get free CI minutes, enough for this project.
