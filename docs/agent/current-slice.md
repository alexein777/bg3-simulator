# Current slice

**L3: Packaging and CI**

**Status:** `verified` (2026-12-06). The commit follows this file. The plan is in
[`docs/slices/L3-packaging-and-ci.md`](../slices/L3-packaging-and-ci.md),
with its outcome and the changes from the design.

Product owner, 2026-12-06: "Tell me first how I can run this locally. Then,
go with L3".

## Built

- **`deploy/api.Dockerfile`:**
  - `python:3.12-slim` with uv 0.11.28, `uv sync --locked`, dependencies
    before code;
  - uv's cache in a BuildKit cache mount, out of the image (1.34 GB → 878 MB;
    the rest is scipy, pandas and matplotlib);
  - a non-root user (uid 10001);
  - one uvicorn process with `--no-proxy-headers`.
- **`deploy/web.Dockerfile`:** a Node 22 build with `VITE_API_BASE_URL=`
  (same origin), then `caddy:2.10-alpine` serving `/srv`.
- **`deploy/Caddyfile`:**
  - `{$SITE_ADDRESS::80}`: plain HTTP locally, automatic HTTPS for a name;
  - a JSON access log; zstd and gzip;
  - security headers (CSP self-only, with inline styles; nosniff, DENY,
    Referrer-Policy; no Server header);
  - `/api/*` and `/health` go to `api:8000` with a 60 s timeout;
  - immutable hashed assets, `no-cache` pages, and an app fallback.
- **`deploy/compose.yml`:**
  - Caddy at a fixed address, 172.30.53.10, the only trusted proxy;
  - 80, 443 and 443/udp (HTTP/3) published;
  - the API health check gates `web`;
  - Caddy data volumes, log rotation 3 × 10 MB, an optional `deploy/.env`
    (template: `deploy/.env.example`).
- **`.dockerignore`**; **`scripts/smoke_test.py`** (`--api-only` for a bare
  API).
- **CI:** a `packaging` job after backend and frontend: compose up `--wait`,
  the smoke test, logs on failure, down.
- **Docs:** [`docs/operations/deploy.md`](../operations/deploy.md) (the
  runbook), the README's "The whole site with Docker", architecture, roadmap,
  history 35, and the L5 DNS step.

## Acceptance evidence (2026-12-06, Docker Desktop 29.1.3, Compose 5.0.0)

1. **One command:** `docker compose -f deploy/compose.yml up --build
   --detach --wait` builds both images (49 s) and serves http://localhost.
   The smoke test passes every check (13), including 162,088.
2. **The API container:**
   - runs as `bg3sim` (uid 10001): one uvicorn process plus its sweep
     workers;
   - takes its settings from the environment (a test override):
     `BG3SIM_MAX_TURNS=5000` gave 422 at 6,000; `BG3SIM_WORKERS=2` gave two
     workers; `BG3SIM_RATE_PER_MINUTE=3` gave 429 with `Retry-After: 60` on
     the fourth request;
   - a forged `X-Forwarded-For` didn't escape that limit;
   - uvicorn saw only Caddy (172.30.53.10).
3. **Own origin only:** headless Chromium (Playwright's shell, with NSS
   libraries unpacked into the scratchpad) clicked Run simulation, got the
   chart (14 points, 0.3 s), and clicked Download report (a 108 KB HTML file
   with its chart). Every request went to `http://localhost`. No console
   errors, exceptions or CSP violations. The screenshot shows the full
   styled app.
4. **Headers:** CSP, nosniff and cache headers are smoke-test checks.
   `SITE_ADDRESS=localhost` (HTTPS from Caddy's local CA):
   - `http://` answers 308 to `https://`;
   - HTTPS serves HTTP/2 with a verified certificate and advertises HTTP/3;
   - the smoke test passes over TLS.
5. **CI:** waits for the push.
6. **Runbook:**
   - the laptop section was followed as written, including
     `HTTP_PORT=8080`;
   - the log commands in "Day to day" were run against real logs;
   - the server section waits for L5.
7. **Unchanged:**
   - pytest 493 passed; ruff; format; mypy (110 files);
   - `mypy --strict` on both scripts;
   - the frontend isn't touched.

## Open points

- **Minor:** IPv6 visitors may arrive as the Docker gateway (172.30.53.1),
  sharing one rate limit. So the AAAA record waits for the runbook's address
  check on the server (L5).
- **Minor:** the API image carries scipy, pandas and matplotlib (about
  250 MB), which the API doesn't use. Trimming them means splitting the
  package's dependencies; backlog.
- **Nit:** no HSTS header yet. Add it at L5, once HTTPS works on the real
  domain.
- **Note:** the site is left running locally at http://localhost. Stop it
  with `docker compose -f deploy/compose.yml down`.

## Follow-up: CI's mypy failure (2026-12-06)

- **Failure:** the first push failed the backend job's mypy step:
  `tests/api/test_limits_api.py:79: Returning Any from function declared to
  return "int"`.
- **Cause:**
  - Starlette 1.10 (locked) imports `httpx2` when type-checking. Only
    `httpx` is installed, so `TestClient` responses are `Any`. At runtime it
    falls back to `httpx`, with a `StarletteDeprecationWarning` (the suite's
    one warning).
  - It passed locally because my checks ran in the stale `./env` (mypy
    1.19, Starlette 0.52), not the lock.
- **Fix:**
  - the test annotates the status as `int`;
  - the README and architecture commands now use `uv run --locked --extra
    dev`, as CI does.
- **Evidence:** CI's four backend steps in the locked env: ruff, format,
  mypy (110 files), pytest 493 passed, 100%.
- **Swapped `httpx` for `httpx2`** (product owner, 2026-12-06: "Yes,
  swap"):
  - the dev extra pins `httpx2>=2.18`. The lock adds httpx2 and httpcore2
    2.18.0, truststore 0.10.5, and httpx2-jsfetch 1.0 (in-browser Python
    only), and changes no other version;
  - `httpx` stays, required by jupyterlab;
  - `TestClient` responses are typed (`httpx2.Response`), so the test's
    `int` annotation went back to a plain return;
  - the deprecation warning is gone: 493 passed, no warnings;
  - mypy is clean; the API image (no dev extra) rebuilds, and the smoke
    test passes.

## Immediate next action

The product owner pushes. Check that CI's packaging job passes, then L4
(public pages) on the product owner's go.
