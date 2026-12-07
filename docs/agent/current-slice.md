# Current slice

**L5: Launch** · **Status:** `in_progress` (2026-12-07). The plan is
[`docs/slices/L5-launch.md`](../slices/L5-launch.md); the runbook is
[`docs/operations/deploy.md`](../operations/deploy.md). D18 is answered
([`decisions.md`](../roadmap/decisions.md)).

## Done

- **L5a, the site's D18 settings** (`f90d825`, 2026-12-07):
  - `site/config.ts`: `donateUrl` (PayPal), `issuesUrl`, `contactEmail`,
    `sourceUrl` (the public GitHub repository). `feedbackUrl` is gone.
  - Every footer: "Found a bug or have an idea? Open an issue on GitHub, or
    email …", and the links Privacy · Donate · Source code.
  - Donate: the PayPal button; "report anything that looks wrong" opens the
    issues. Privacy: questions by email, since issues are public.
  - Evidence: frontend typecheck, tests and build pass. Headless Chromium on
    the compose site at 1280 and 390 px: the footer fits with no sideways
    scroll, and has no console errors.

## Next: the product owner's step 1

1. Confirm the domain is `bg3simulator.com`: the answer said
   `b3simulator.com`, read as a typo. Both were free on 2026-12-07.
2. Buy it at Cloudflare Registrar (about $11 a year; WHOIS privacy on).
3. Create a Hetzner Cloud server: CX23 (or CAX11 if CX23 can't be ordered),
   Ubuntu 24.04, with the product owner's SSH key, in Germany or Finland.
4. Then step 2 (the agent, with approval): prepare the server per the
   runbook. It needs SSH access, or the product owner runs the commands.

On the server, `deploy/.env` gets `SITE_URL=https://bg3simulator.com`, so
the link previews get their picture and address.

## Open

- The Privacy page says logs are deleted after 14 days, but Docker rotates
  them by size (3 × 10 MB), which can hold more than 14 days at low traffic.
  L5 step 5 must make the retention match.
- `CLAUDE.md` "Ask first" still lists D18 as open product decisions; it
  needs the product owner's approval to change.
