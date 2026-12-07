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

**PO decision (2026-12-07):** post on r/BG3Builds today. Skip the soft
launch; leave the rollback drill for later.

Done before the post (2026-12-07):
- **Uptime monitor:** UptimeRobot (free, the PO's account), HTTP(s) on
  `https://bg3simulator.com/health` every 5 minutes, email alerts. A
  temporary monitor on a 404 address sent the PO a test alert; it's
  deleted.
- **Cost on the server:** measured and recorded in `architecture.md`
  ("Cost per click on the server"). The server is 1.2–1.5× the laptop.
  `deploy/.env` on the server now sets `BG3SIM_MAX_TURN_COST=300`, so a
  Precise run at the cap ends inside Caddy's 60 s; checked with
  `printenv` and the smoke test. The rate limit is back at 60.
- **Disk:** 7% of 75 GB; images about 1 GB, build cache 1.9 GB.

After the post (2026-12-07): the first feedback, a Reddit comment, asked
for crits below 18–20. `549a52b` lets the UI go down to 10–20 (the engine
and API already took 1–20). It needs a push and a server update (runbook
"Updating"), run by the PO.

Next:
1. **Log retention, by 2026-12-21.** No log line can be older than 14
   days before then, so the Privacy page holds until that date. A likely
   fix: Docker's `journald` log driver with journald's
   `MaxRetentionSec=14day`; decide with the PO.
2. **After the post:** watch the 429, 502 and 503 counts and `docker
   stats`. Many 503s mean more CPUs (a Hetzner resize, the PO's call).
3. **The rollback drill** (runbook "Rolling back"), later.
4. Maybe make 300 the code's default turn-cost cap, so a laptop matches
   the server.
5. Then close L5: its acceptance criteria, `history.md`, the slice index.

## Open

- **Log retention:** the Privacy page says logs are deleted after 14 days,
  but Docker rotates them by size (3 × 10 MB), which can hold more than 14
  days at low traffic. Make them match before the soft launch: a change in
  the code or `compose.yml`, or the Privacy page, with the product owner.
- **IPv6:** no AAAA record until "Check visitor addresses" shows real IPv6
  addresses (L3, runbook "DNS").
