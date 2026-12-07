# Roadmap

Last updated 2026-12-06. Where the project is going, and the order of the next
slices.

- Each planned slice has its own plan in [`docs/slices/`](../slices/README.md).
- What was built, and when, is in [`history.md`](history.md).
- Decisions and the working agreement are in [`decisions.md`](decisions.md).
- The slice in progress is tracked in
  [`docs/agent/current-slice.md`](../agent/current-slice.md).

## Goal

A BG3-faithful **damage-per-turn and probability analyzer for builds**:

- describe a character and its turn;
- simulate it against target ACs, resistances and saves;
- compare builds.

Started as a personal tool (a notebook, then a small web UI). On 2026-12-06
the product owner proposed publishing it at its own domain for other
players. It would be free to use, with an optional donation link, and not
monetized (D18). That's what phases 2–4 below are for.

Full combat simulation (HP, positioning, encounters) is **not** a goal. Don't
drift into it without the product owner's approval.

## Where it stands (2026-12-06)

- **Engine** (Python, `src/bg3sim`):
  - attack rolls with advantage, Halfling Luck and crit ranges;
  - damage with dice modifiers (GWF, Savage Attacker);
  - once-per-turn riders (Sneak Attack);
  - several attack rolls for one action;
  - saving throws (half or none);
  - target resistances, vulnerabilities and immunities;
  - turn budgets;
  - seeded, reproducible runs; AC sweeps in a process pool.
- **API** (FastAPI): `/health`, `/api/v1/simulations/turns`,
  `/api/v1/simulations/sweep/ac`.
- **App** (React):
  - **build editor:** character, equipment, turn;
  - **spells:** 8 cantrips, 5 leveled spells with slots, custom spell attacks
    and saves, Hex and Hunter's Mark;
  - **target:** AC, resistances, save bonuses, health;
  - **results:** average with its margin, statistics, saving-throw
    statistics, a damage vs AC chart with tabs, and a damage breakdown;
  - comparison with a pinned build A, saved builds, and a downloadable HTML
    report.
- **Quality:** 444 frontend tests and 433 backend tests (100% branch
  coverage), with strict type checks. Every rule is listed with its source in
  [`docs/rules/mechanics.md`](../rules/mechanics.md).

## Phases

| Phase | What | Status |
|---|---|---|
| 1. Engine and app | Engine, API, app, spells (R0, S1–S11, P1–P2, E1, R1) | Done: see [history](history.md) |
| 2. Ready to launch | L1–L4: safe limits, cost per click, packaging, public pages | **Done** (2026-12-06): L1–L4 |
| 3. Launch | L5: domain, server, deploy and checks, together with the product owner | After phase 2 |
| 4. After launch | L6 share links, then slices picked from feedback and the backlog | Later |

## Ordered slices

One slice at a time, each tested thoroughly ("do not one-shot everything").
Each must leave the app working. A plan can change when the slice before it
teaches something; the plan file says why.

| # | Slice | Goal | Plan | Status |
|---|---|---|---|---|
| – | **C1 CI** | Every push and pull request runs lint, format, types and tests for both halves | [C1](../slices/C1-ci.md) | done 2026-12-06; first GitHub run pending the push |
| 1 | **L1 Request limits** | No single visitor can tie up the server: size caps, a cap on simultaneous runs with a polite "busy", a per-visitor rate limit, and a self-healing sweep pool | [L1](../slices/L1-request-limits.md) | done 2026-12-06 |
| 1b | **L1b Work caps** | One request can't ask for unbounded work: a turn's estimated cost and a request's size are capped, with a message that says what to remove | [L1b](../slices/L1b-work-caps.md) | done (2026-12-07) |
| 2 | **L2 Cost per click** | One click costs a bounded, measured amount of CPU, and repeating a seeded run costs nothing | [L2](../slices/L2-cost-per-click.md) | done 2026-12-06 |
| 3 | **L3 Packaging and CI** | One command runs the whole site (API, built app, HTTPS proxy) the same way on a laptop and the server, and every push is tested | [L3](../slices/L3-packaging-and-ci.md) | done 2026-12-06; the CI packaging job's first run pending the push |
| 4 | **L4 Public pages** | A first-time visitor learns what it does and doesn't model, that it's unofficial, and where to give feedback or donate | [L4](../slices/L4-public-pages.md) | done (2026-12-06) |
| 4b | **S12 Bonuses from gear and effects** | A player adds what gear and effects give weapon attacks and spells (attack roll bonuses, extra damage, spell save DC bonuses), as named rows of dice plus a flat amount, e.g. Arcane Acuity | [S12](../slices/S12-bonuses.md) | done (2026-12-07) |
| 5 | **L5 Launch** | The site is live on the product owner's domain over HTTPS, smoke-tested and monitored, with a known rollback | [L5](../slices/L5-launch.md) | in progress: domain bought; Hetzner account verified; next the server |
| 6 | **L6 Share links** | A player can copy a link that opens the app with their build and target filled in, with nothing stored on the server | [L6](../slices/L6-share-links.md) | planned |

L1–L4 don't need D18 answered, except where their plan says so (limit values,
links). L5 does.

## Launch: costs and who does what

Rough prices, December 2026; check before buying.

| Item | Cost | Notes |
|---|---|---|
| Domain (.com) | about $10–15 a year | Cloudflare and Porkbun sell near cost |
| Server: 2 vCPU, 4 GB | about €4–8 a month | Fixed price; see D18.2 |
| HTTPS, uptime monitor, CI | free | Let's Encrypt via Caddy, UptimeRobot, GitHub Actions (CI is in place: C1) |
| Donations | free | A link (D18.3) |

**The product owner:**
- buys the domain and the server, and sets the DNS records;
- gives the agent SSH access, or runs the commands the runbook lists;
- approves the public deploy and any push (hard stops);
- answers D18.

**The agent:** everything else, up to "run this command", in L1–L6.

## Backlog (unordered)

Picked up when feedback or the product owner asks; each gets a plan in
`docs/slices/` when it's next.

**Game rules and modeling:**
- casting Hex or Hunter's Mark this turn (a bonus action, then the mark on the
  turn's later hits);
- the target's advantage, disadvantage and Halfling Luck on saves in the UI
  (the engine supports them), and a spell save DC bonus for items;
- advantage and disadvantage sources that cancel out;
- crit-immune targets;
- thrown weapons, and separate melee and ranged weapon sets;
- Ray of Frost's double damage on a Wet target, Shocking Grasp's advantage
  against metal armour, and Guiding Bolt's advantage for the next attack;
- more than one target for area spells (Fireball);
- spell slots tracked across turns (D15 defers it).

**App:**
- open a saved report in the app, from its embedded data (E1 follow-up);
- a CLI.

**Performance and scale:**
- a faster engine: a vectorized fast path (for example with numpy), if L2's
  measurements show the server can't keep up;
- running the engine in the browser (Pyodide/WebAssembly), so the server does
  no simulation at all. A large change; only if traffic outgrows a small
  server;
- **P3: split one run across processes** (deferred 2026-11-08, needs D8):
  - seeds per fixed-size chunk, with `TurnStats` merged across chunks;
  - on this laptop it would only take a Precise result from 11.5 s to about
    6 s. The chart is already parallel, and its 13 ACs fill the 12-worker
    pool;
  - it would change every seeded API number, and the API would no longer
    match the notebook for the same seed;
  - revisit if build comparison needs Precise-level margins (about ±0.04
    damage per turn), or on a machine with many fast cores.

**Housekeeping:** pruning unused dependencies (#13).

## Known issues

| # | Severity | Issue | Where | Slice |
|---|---|---|---|---|
| 13 | Minor | `numpy`, `pandas`, `scipy`, and `typer` are declared dependencies but `src` never imports them. Removing them needs approval. | `pyproject.toml` | backlog |
| 15 | Minor | The engine doesn't clamp negative damage: a component's flat bonus can push it below 0. The UI avoids this with a minimum ability score of 8. | `engine/damage.py` | backlog |
| 17 | Minor | After P2, a 3-attack turn takes about 65–100 µs and about 148 Python calls; the same dice as bare ints take 11 µs. The rest is spread out: result objects, the action budget, and `random.randrange` (about 15%). L2 measured a first Standard click at 0.9–2.4 s on two CPUs, enough for launch; repeats are cached. | `engine/` | backlog (faster engine) |

Fixed issues are listed in [history](history.md#fixed-issues).
