# Current slice

**L5: Launch** · **Status:** `in_progress` (2026-12-07). The plan is
[`docs/slices/L5-launch.md`](../slices/L5-launch.md); the runbook, with the
exact commands, is [`docs/operations/deploy.md`](../operations/deploy.md).
D18 is answered ([`decisions.md`](../roadmap/decisions.md)).

## How we work from here (product owner, 2026-12-07)

- **The product owner runs every command on the server.** They want to learn
  how to deploy an app. The agent doesn't SSH in.
- **One step at a time:** give one short block of commands, say what each
  line does and why, say what the output should look like, then wait for
  the pasted output and check it before the next step.
- Plain, short sentences. Explain new terms (SSH host key, apt, ufw, Docker
  group, compose, Caddy, TLS certificate) the first time they come up.
- **Ask first** before the first deploy: it makes the site public
  (CLAUDE.md, "Ask first").
- Never ask for the private key (`~/.ssh/id_ed25519`) or paste secrets.
  `deploy/.env` holds no secrets.

## Where things stand

- **Domain:** `bg3simulator.com`, at Cloudflare Registrar.
- **DNS:** done 2026-12-07. An A record `@` → `89.167.112.149`; Cloudflare
  (1.1.1.1) answers the server's own address, so the proxy is off ("DNS
  only"). No AAAA or `www` record, on purpose.
- **Server:** Hetzner Cloud `bg3sim-1`, public IPv4 `89.167.112.149`, IPv6
  `2a01:4f9:c014:e451::1`. Made by the product owner on 2026-12-07 with
  their SSH key. Seen at first login (2026-12-07): **Ubuntu 26.04.1 LTS
  (resolute)**, not the runbook's 24.04 (Docker's docs list 26.04 as
  supported); x86_64; 2 vCPU; 3.7 GiB memory; no swap; 75 GB disk. Host
  key: ED25519 `SHA256:L34nmEoa9LFSCI1FnBH8YnTeZWFqUSN9rdmwe+MjtTQ`, now
  in the laptop's `~/.ssh/known_hosts`.
- **The first deploy is done (2026-12-07): the site is live** at
  `https://bg3simulator.com`, running `681d27b`, tagged
  `deploy-2026-12-07` on the server. Every step was run by the PO:
  - updates and a reboot (kernel `7.0.0-48`); unattended upgrades on;
  - user `deploy`; password logins off in
    `/etc/ssh/sshd_config.d/10-keys-only.conf` (`sshd -T` checked, a
    password attempt refused); root logs in with a key only;
  - ufw: 22, 80 and 443 only, IPv4 and IPv6;
  - Docker 29.10.1 and Compose v5.8.1 from Docker's repository; `deploy`
    in the `docker` group; git 2.53, Python 3.14.4;
  - `deploy/.env`: the domain in `SITE_ADDRESS` and `SITE_URL`; limits at
    their defaults;
  - the build took 47 s; api 87 MiB, web 14 MiB at rest.
- **Evidence:** Caddy logged `certificate obtained successfully` (Let's
  Encrypt) at start. The smoke test passed from the server, 18 checks,
  including 162,088. `http` answers 308 to `https`. The PO checked the
  certificate, the footer's commit and a run in a browser.
- **Visitor addresses work:** 10+ distinct public addresses in the access
  log; none from `172.30.53.x` (count 0). The server's own smoke test shows
  as `89.167.112.149`. The PO's iPhone came through iCloud Private Relay
  (`104.28.80.235` at icanhazip, `104.28.130.134` at the site; both are
  Belgrade exits in Apple's egress list, and relay addresses differ per
  site). Note: Private Relay and mobile carriers put many people behind one
  address, so they share a rate limit; watch the 429 counts.
- **SSH key:** `~/.ssh/id_ed25519` in WSL. If it has a passphrase, `ssh`
  asks for it each time (or once after `ssh-add`).
- **Code:** the repository is public on GitHub
  (`alexein777/bg3-simulator`), so the server clones it over HTTPS with no
  deploy key. GitHub `main` is at `681d27b`. Later commits (the handoff
  docs) don't change the site, but must be pushed before the server can
  pull them.
- **Done before this:** L5a (site links, `f90d825`); S12 bonuses (`50575cf`,
  `71b2469`); L1b work caps (`c126297`, `987f396`). See `history.md`
  entries 37–38.

## Next

The first deploy's steps are in the runbook now (`deploy.md`, "On a
server"), with today's lessons. Keep the same way of working: the PO runs
each server command.

L5's plan, steps 5–8, before any public post:
1. **Uptime monitor:** a free one on `https://bg3simulator.com/health`
   that emails the PO (they make the account), with one test alert.
2. **Log retention** (see Open): settle it with the PO.
3. **Cost on the server:** `python3 scripts/measure_click.py
   https://bg3simulator.com` with `BG3SIM_RATE_PER_MINUTE=0` set briefly;
   record it in `architecture.md`, and check `BG3SIM_MAX_TURN_COST`
   against it.
4. **Disk use,** then **the rollback drill** (runbook "Rolling back").
5. **Soft launch** to a few players, then the wider launch. The PO asked
   for a r/BG3Builds post on 2026-12-07, and the agent drafted it (the PO
   keeps the text). The plan puts it after the soft launch; the timing is
   the PO's call.

## Open

- **Log retention:** the Privacy page says logs are deleted after 14 days,
  but Docker rotates them by size (3 × 10 MB), which can hold more than 14
  days at low traffic. Make them match before the soft launch: a change in
  the code or `compose.yml`, or the Privacy page, with the product owner.
- **L1b's cost weights** were measured on the laptop. Re-measure on the
  server (Next, 3).
- **IPv6:** no AAAA record until "Check visitor addresses" shows real IPv6
  addresses (L3, runbook "DNS").
