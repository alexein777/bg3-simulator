# L5: Launch

**Status:** in progress (2026-12-07) · **Size:** S (mostly steps, little
code) · **Depends on:** L1–L4, and D18 (answered 2026-12-07). Every
public-facing step needs the product owner's approval.

**Progress:**
- **L5a, done (`f90d825`):** the site shows the D18 answers: the PayPal
  donation link; feedback by GitHub issues or email in every footer; a
  source code link; privacy questions by email.
- **Step 1, done (2026-12-07):** `bg3simulator.com` is bought; the
  Hetzner server is made, at `89.167.112.149`, with the product owner's
  SSH key.
- **Step 3, done (2026-12-07):** an A record `bg3simulator.com` →
  `89.167.112.149`, "DNS only"; no AAAA record yet.
- **Steps 2 and 4, done (2026-12-07):** the product owner ran every server
  command, to learn deploying; the agent explained and checked each step.
  The server is prepared per the runbook, and the site is live at
  `https://bg3simulator.com` (`681d27b`, tagged `deploy-2026-12-07`): the
  certificate is valid, `http` redirects, and the smoke test passes. The
  runbook now has the lessons (Ubuntu 26.04, SSH settings in their own
  file, Docker's exact commands, the certificate checks).
- **Step 5, mostly done (2026-12-07):** an UptimeRobot monitor on
  `/health`, with a test alert received; the click cost measured on the
  server, and the turn-cost cap set to 300 there; disk at 7%. Log
  retention is due by 2026-12-21.
- **The product owner's call (2026-12-07):** the r/BG3Builds post goes out
  today, without the soft launch; the rollback drill (step 6) comes later.
- Done first, at the product owner's request: S12, bonuses from gear and
  effects (`50575cf`, `71b2469`), and L1b, work caps (`c126297`).

## Goal

The site is live on the product owner's domain over HTTPS:
- smoke-tested;
- monitored;
- with a rollback that has been tried once.

## Why

Phase 3 of the roadmap. L1–L4 make the app safe and ready; this slice puts it
on the internet, in an order where every step can be checked before the next.

## Scope

- **In:**
  - the domain and DNS;
  - the server;
  - the first deploy;
  - monitoring;
  - a soft launch.
- **Out:** promotion beyond the soft launch (the product owner's call
  afterwards).

## Design: the steps

Each step lists who does it. **PO** is the product owner; **agent** is the
coding agent. The runbook from L3 has the exact commands.

1. **PO:** buy the domain and the server (D18.1, D18.2). Give the agent SSH
   access, or run the runbook commands with the agent.
2. **Agent, with PO approval:** prepare the server per the runbook: updates,
   firewall, deploy user, SSH keys only, Docker.
3. **PO:** a DNS A record to the server. An AAAA record only once the
   runbook's "Check visitor addresses" shows real IPv6 addresses (L3 found
   Docker's IPv6 forwarding can hide them). Optionally put Cloudflare's
   free proxy in front, for caching and attack protection. If so, the
   trusted-proxy setting (L1) must include it.
4. **Agent, with PO approval for the public deploy:**
   - deploy with compose;
   - Caddy gets the certificate;
   - run the smoke test against `https://<domain>`.
5. **Agent:**
   - set up a free uptime monitor on `/health`, alerting the PO by email;
   - check log rotation, and the retention from L4;
   - check disk use.
6. **Agent:** a rollback drill: deploy the previous tag, smoke-test, then
   roll forward.
7. **PO:** soft launch to a few players. **Agent:** watch CPU, response times
   and the 429 and 503 counts for a week, and tune the L1 and L2 settings if
   needed.
8. **PO:** wider launch (for example a post on r/BG3Builds) when the soft
   launch is quiet.

## Acceptance criteria

1. `https://<domain>` serves the app with a valid certificate, and `http`
   redirects to it.
2. The smoke test passes against the live site, including the 162,088
   contract total.
3. The uptime monitor is active, and its alert reached the PO once (a test
   alert).
4. The rollback drill worked; its timing is noted in the runbook.
5. A week of soft-launch numbers is recorded in `history.md`, with any
   setting changes.

## Open questions

None: D18 is answered (see `decisions.md`). Cloudflare's proxy stays off at
first, so Caddy gets its certificate directly and the logs show real
visitor addresses. Turn it on if the site is attacked, and add it to the L1
trusted proxies then.
