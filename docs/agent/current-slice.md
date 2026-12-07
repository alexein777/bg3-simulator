# Current slice

**L5: Launch** · **Status:** `in_progress` (2026-12-07). The plan is
[`docs/slices/L5-launch.md`](../slices/L5-launch.md); the runbook is
[`docs/operations/deploy.md`](../operations/deploy.md). D18 is answered
([`decisions.md`](../roadmap/decisions.md)). Hetzner verified the product
owner's identity on 2026-12-07.

## Done

- **L5a, the site's D18 settings** (`f90d825`): PayPal donations; feedback
  by GitHub issues or email in every footer; a source code link.
- **S12, bonuses from gear and effects** (`50575cf`, follow-up `71b2469`),
  done in between at the product owner's request: see
  [`S12-bonuses.md`](../slices/S12-bonuses.md) and `history.md` entry 37.
- **L1b, work caps** (`c126297`, `987f396`), done in between at the product
  owner's request: see [`L1b-work-caps.md`](../slices/L1b-work-caps.md) and
  `history.md` entry 38.
- **Step 1, partly:** `bg3simulator.com` is bought (Cloudflare Registrar).
  The product owner's SSH key is `~/.ssh/id_ed25519` (ed25519; the public
  half is `~/.ssh/id_ed25519.pub`).

## Next

1. Walk the product owner through creating the server, one screen at a
   time: Hetzner Cloud console → a project → Add server; location
   Falkenstein, Nuremberg or Helsinki; Ubuntu 24.04; type CX23 (shared
   vCPU, x86), or CAX11 (Arm) if CX23 can't be ordered; public IPv4 and
   IPv6 on; paste `~/.ssh/id_ed25519.pub` as the SSH key; no volumes or
   backups (the server keeps no data); name it `bg3sim-1`.
2. Then L5 step 2, with approval: prepare the server per the runbook. The
   product owner runs each command, or gives the agent SSH access.
3. Step 3: Cloudflare DNS, an A record `bg3simulator.com` → the server's
   IPv4, "DNS only" (grey cloud). No AAAA record yet (see the plan).
4. On the server, `deploy/.env` gets `SITE_URL=https://bg3simulator.com`.

## Open

- The Privacy page says logs are deleted after 14 days, but Docker rotates
  them by size (3 × 10 MB), which can hold more than 14 days at low traffic.
  L5 step 5 must make the retention match.
- **At launch:** rerun `scripts/measure_click.py` on the server (L2) and
  check `BG3SIM_MAX_TURN_COST` against it (L1b's weights were measured on
  the laptop).
