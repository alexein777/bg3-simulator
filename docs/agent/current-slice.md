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
- **Server:** Hetzner Cloud, public IPv4 `89.167.112.149` (and IPv6), made
  by the product owner on 2026-12-07 with their SSH key. The walkthrough
  asked for Ubuntu 24.04, CX23 (x86) or CAX11 (Arm), named `bg3sim-1`. The
  type and name weren't confirmed: `uname -m` tells x86_64 or aarch64.
  Nothing has been run on it yet.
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

## Next: the steps, in order

Runbook section "On a server". The notes add what the runbook doesn't say;
fold each lesson into the runbook as it's learned (L5 is where it gets
fixed).

1. **Before starting:** a WSL terminal open. DNS is already done.
2. **First login:** `ssh root@89.167.112.149`. Explain the host key prompt
   (trust on first use: type `yes`; it's saved in `~/.ssh/known_hosts`).
   Then `lsb_release -a; uname -m; nproc; free -h; df -h /` to see what we
   got.
3. **Runbook 1, updates:** `apt update && apt upgrade -y && apt install -y
   unattended-upgrades`. If `/var/run/reboot-required` exists afterwards,
   `reboot` and log in again.
4. **Runbook 2, the deploy user, keys only.** Watch for:
   - Before closing the root session, test `ssh deploy@89.167.112.149` from
     a second terminal. A mistake here can lock us out (the fallback is
     Hetzner's web console).
   - Ubuntu 24.04 reads `/etc/ssh/sshd_config.d/*.conf` first, and the
     first value wins, so a file there can override the runbook's `sed`.
     Check with `ls /etc/ssh/sshd_config.d/` and
     `sshd -T | grep -iE 'passwordauthentication|permitrootlogin'`:
     `passwordauthentication no`, `permitrootlogin without-password`.
5. **Runbook 3, firewall:** `ufw allow OpenSSH && ufw allow 80 && ufw allow
   443 && ufw --force enable`, then `ufw status`. Note: Docker's published
   ports bypass ufw. That's fine here: only Caddy's 80 and 443 are
   published.
6. **Runbook 4, Docker:** the runbook only links the docs. Give the exact
   commands from docs.docker.com/engine/install/ubuntu, read at the time
   (the apt repository and its key, then `docker-ce`, `docker-ce-cli`,
   `containerd.io`, `docker-buildx-plugin`, `docker-compose-plugin`). Then
   `usermod -aG docker deploy` (the group applies from the next login),
   and check `docker version` and `docker compose version` as `deploy`.
   Add the exact commands to the runbook.
7. **Runbook 5, the code, as `deploy`:**
   `git clone https://github.com/alexein777/bg3-simulator.git ~/bg3-simulator`,
   on `main` (`git` comes with Ubuntu's server image; else `apt install -y
   git` as root). Check `git log --oneline -1` shows the pushed head.
8. **Runbook 6, settings:** `cp deploy/.env.example deploy/.env`, then set
   `SITE_ADDRESS=bg3simulator.com` and `SITE_URL=https://bg3simulator.com`.
   Leave the limits at their defaults.
9. **Ask the product owner to approve the first deploy** (it makes the site
   public). Then runbook "First deploy": the compose command with
   `GIT_COMMIT` (the first build takes several minutes), then
   `python3 scripts/smoke_test.py https://bg3simulator.com` (standard
   library only; the server's Python 3.12 runs it). Also check
   `curl -I http://bg3simulator.com` redirects to HTTPS, and the
   certificate in a browser.
10. **Check visitor addresses** from the product owner's phone on mobile
    data (runbook "Day to day"). If every request shows `172.30.53.1`,
    stop: the rate limit can't tell visitors apart.
11. **Tag the deploy:** `git tag deploy-YYYY-MM-DD` on the server.

Then L5's plan, steps 5–8:
- a free uptime monitor on `https://bg3simulator.com/health` that emails
  the product owner (they make the account), with one test alert;
- log retention (see Open);
- `python3 scripts/measure_click.py https://bg3simulator.com` with
  `BG3SIM_RATE_PER_MINUTE=0` set briefly, recorded in `architecture.md`,
  and `BG3SIM_MAX_TURN_COST` checked against it;
- disk use; the rollback drill; then the soft launch.

## Open

- **Log retention:** the Privacy page says logs are deleted after 14 days,
  but Docker rotates them by size (3 × 10 MB), which can hold more than 14
  days at low traffic. Make them match before the soft launch: a change in
  the code or `compose.yml`, or the Privacy page, with the product owner.
- **L1b's cost weights** were measured on the laptop. Re-measure on the
  server (above).
- **IPv6:** no AAAA record until "Check visitor addresses" shows real IPv6
  addresses (L3, runbook "DNS").
