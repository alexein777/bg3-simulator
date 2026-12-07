# BG3 Simulator

BG3 Simulator is a Python-first combat simulation engine with a lightweight FastAPI wrapper and a React UI: describe a BG3 character and its turn, and see its damage per turn.

## Project layout

- `src/bg3sim/domain`: Core combat rules and value objects.
- `src/bg3sim/engine`: Simulation mechanics and resolution routines.
- `src/bg3sim/reporting`: Metrics and plotting helpers.
- `src/bg3sim/scenarios`: Parameter sweeps and preset plans.
- `src/bg3sim/application`: Use-case orchestration services.
- `src/bg3sim/api`: FastAPI transport layer.
- `frontend`: Vite + React + TypeScript UI.

## Backend: run locally

### 1. Install Python dependencies

With [uv](https://docs.astral.sh/uv/), from `uv.lock`, the same versions CI
uses (into `.venv`):

```bash
uv sync --locked --extra dev
```

### 2. Start API server

```bash
uv run --locked --extra dev uvicorn bg3sim.api.app:app --reload --reload-dir src --host 0.0.0.0 --port 8000 --app-dir src
```

- `--reload-dir src` keeps the file watcher out of `node_modules` and the
  venvs; without it, the watcher uses most of a CPU core.
- AC sweeps (the damage-vs-AC chart) run in a pool of worker processes, by
  default one per CPU. Set `BG3SIM_WORKERS=1` to sweep in the server process
  instead.
- **Limits for a shared server** (all optional; the defaults suit a public
  site):

  | Variable | Default | What it limits |
  |---|---|---|
  | `BG3SIM_MAX_TURNS` | 100000 | turns in one run |
  | `BG3SIM_MAX_SWEEP_TURNS` | 10000 | turns per AC in a chart |
  | `BG3SIM_MAX_SWEEP_ACS` | 20 | ACs in one chart |
  | `BG3SIM_MAX_TURN_COST` | 500 | one turn's estimated cost to simulate, in microseconds (its attack rolls, parts and dice) |
  | `BG3SIM_MAX_BODY_BYTES` | 131072 | a request's size (128 KB); over it, 413 |
  | `BG3SIM_MAX_CONCURRENT` | one per sweep worker, at least 2 | simulations at once |
  | `BG3SIM_QUEUE_SECONDS` | 10 | wait for a free slot before "busy" (503) |
  | `BG3SIM_RATE_PER_MINUTE` | 60 | simulation requests per client a minute; `0` turns it off |
  | `BG3SIM_TRUSTED_PROXIES` | none | proxies whose `X-Forwarded-For` is believed (addresses or networks, comma-separated) |
  | `BG3SIM_CACHE_ENTRIES` | 256 | answers to seeded requests kept per route, so a repeat is instant; `0` turns the cache off |

  One click on Run is 2 requests, or 4 with A pinned. If the limit gets in
  the way while you develop, start the server with `BG3SIM_RATE_PER_MINUTE=0`.

### 3. Verify API

```bash
curl http://localhost:8000/health
```

You should get:

```json
{"status":"ok"}
```

## Frontend: run locally

Node.js and npm are required.

### 1. Install frontend dependencies

```bash
cd frontend
npm install
```

### 2. Configure API URL (optional)

```bash
cp .env.example .env
```

By default, the frontend uses `http://localhost:8000`.

### 3. Start Vite dev server

```bash
npm run dev
```

Open the URL printed by Vite (usually `http://localhost:5173`).

### 4. Use it

1. Pick an example at the top (**Thief Rogue 4**, **Champion Fighter 4** or
   **Agonising Warlock 5**), or edit the current build.
2. **Character:** level (sets proficiency), the six ability scores (weapon
   attacks use Strength or Dexterity), class features (Sneak Attack dice,
   Extra Attack, crit range, fighting style), spellcasting (the ability your
   spell attacks use, and Agonising Blast) and feats (including Spell
   Sniper).
3. **Equipment:** weapons for the main hand and off hand, their enchantment,
   and any extra damage on hit.
4. **Your turn:** add main-hand attacks (Action), off-hand attacks (Bonus
   action) and spells (a whole Action each), or press **Fill turn**. Set
   advantage on each one, and pick a **Mark on the target**: Hex (+1d6
   necrotic on every hit from an attack roll, weapon or spell, each beam) or
   Hunter's Mark (+1d6 on every weapon hit), assumed cast on an earlier turn.
   Each card shows what the engine will roll, e.g.
   `+7 to hit · 1d4 + 5 piercing`, or `+7 to hit · 1d10 + 4 force` with
   "2 beams".
   - A spell card picks a cantrip (Fire Bolt, Ray of Frost, Bone Chill,
     Shocking Grasp, Thorn Whip, Eldritch Blast), which grows at character
     level 5 and 10, or a leveled spell (Guiding Bolt, Chromatic Orb,
     Inflict Wounds, Scorching Ray) with a **Spell slot** from its level to
     6: higher slots add dice, or rays for Scorching Ray. Slots aren't spent,
     and the card says when a full caster of your level wouldn't have that
     slot yet. Chromatic Orb also picks its damage type.
   - Save spells: Sacred Flame and Toll the Dead (cantrips) and Fireball
     (with a slot) make the target save against your spell save DC, like a
     custom saving throw spell. Toll the Dead rolls d12s against a hurt
     target and d8s at full health: set that under Target.
   - Or it picks **Custom spell attack**: type its name, damage dice, damage
     type and number of attack rolls, and the run rolls exactly that. It
     starts as a copy of the spell the card had.
   - Or **Custom saving throw spell**: its name, damage dice, damage type,
     which save the target makes, and whether a success takes half or no
     damage. The target saves against your spell save DC (8 + proficiency +
     spellcasting modifier, shown under Spellcasting). A turn can be only
     saves.
5. **Target:** set the AC (1–36, slider or stepper), whether an ally is next
   to it (Sneak Attack) and whether it's already hurt (Toll the Dead); under
   **Resistances** any damage types the target is resistant to (half,
   rounded down), vulnerable to (double) or immune to; and under **Saving
   throws** the target's bonus to each save (+0 by default). Then press
   **Run simulation**. Results show:
   - the average damage per turn, and the change since the previous run. The
     ± after it is the 95% margin from dice luck: the true average is very
     likely within it. More turns shrink it; a fixed seed only makes it
     repeatable;
   - tiles for the typical, good and best turn, whiffed turns, and hit and
     crit chance per attack roll ("–" when the turn makes none). A turn with
     saves adds a **Saving throws** group: how often the target fails, and
     the damage it takes per save;
   - a **damage vs AC** chart, with the previous run as a dashed line. Every
     AC uses the run's turns, up to 10,000. Tap, drag or use the arrow keys to
     read any AC. The tabs under the chart (DPT, Median, p90, p95, Max, Hit %,
     Crit %, Whiffed %) plot another statistic instead. Hit % and Crit % are
     disabled for a turn without attack rolls. Saves don't depend on AC, so
     they have no tab;
   - where the damage comes from: what each source rolled, then a row for
     each resistance, vulnerability or immunity with what it took away or
     added.
6. **Compare builds:** press **Pin as A**, then change the build (or load the
   other example) and run again.
   - Every run is compared with A under the same target (AC and resistances),
     seed and turns: A is rerun when those change.
   - The chart's dashed line is A, and the readout shows A's value and the
     difference at each AC.
   - **Swap with A** edits A and pins the other build; **Unpin** goes back to
     the previous-run comparison.
7. **Your builds:** the page keeps your build, target, settings and pinned A
   across reloads.
   - **Save build** keeps the current build under its name.
   - Click a saved build to load it, or **×** to delete it.
   - Everything stays in this browser (`localStorage`).
8. **Download report** (in the Results header) saves the latest run as one
   HTML file, with A if one is pinned. It holds the build, the conditions, every
   statistic, a chart and table for each statistic at every AC (switch with the
   tabs; no JavaScript), and the comparison with A.
   - It opens offline in any browser. Print it to save a PDF: printing uses a
     light theme and the statistic whose tab is selected.
   - It also embeds the raw run data, for a later "open report" feature.

The game rules the UI applies are listed in `docs/rules/mechanics.md` ("UI build
rules").

## The whole site with Docker

To run the site the way a server does (the built app and the API behind
Caddy, on http://localhost):

```bash
docker compose -f deploy/compose.yml up --build --detach --wait
python3 scripts/smoke_test.py http://localhost
```

Deploying to a server, updating and rolling back are in
[`docs/operations/deploy.md`](docs/operations/deploy.md).

## CORS configuration

Backend CORS is preconfigured for local Vite hosts:

- `http://localhost:5173`
- `http://127.0.0.1:5173`
- `http://localhost:4173`
- `http://127.0.0.1:4173`

Override allowed origins with:

```bash
BG3SIM_CORS_ORIGINS='http://localhost:5173,http://localhost:3000'
```

## Tests and checks

### Backend

The same commands CI runs, in the locked environment:

```bash
uv run --locked --extra dev pytest --cov --cov-report=term-missing  # tests, coverage (gate: 95%)
uv run --locked --extra dev ruff check .
uv run --locked --extra dev ruff format --check .
uv run --locked --extra dev mypy                                    # strict type check
```

### Frontend

```bash
cd frontend
npm run test
npm run typecheck
```

### CI

`.github/workflows/ci.yml` runs on every push and pull request, once the
repository is on GitHub:

- **backend:** installs from `uv.lock` (`uv sync --locked --extra dev`, which
  fails if the lock is out of date), then runs ruff check, ruff format check,
  strict mypy, and pytest with the 95% coverage gate;
- **frontend:** `npm ci`, then the type check, tests and production build.

To run the backend checks exactly as CI does:

```bash
uv sync --locked --extra dev
uv run ruff check . && uv run ruff format --check . && uv run mypy
uv run pytest --cov --cov-report=term-missing
```

## Current API endpoints

- `GET /health`
- `POST /api/v1/simulations/turns`
- `POST /api/v1/simulations/sweep/ac`

## Editor

The VS Code workspace settings (`.vscode/`) format and organize imports on save with the
Ruff extension (`charliermarsh.ruff`), using `pyproject.toml`: 88 columns, single quotes.
Black is not used.

## Documentation

- `docs/architecture/`: layers, resolution order, error mapping, conventions,
  performance (`architecture.md`), the original design sketches, and a
  file-tree snapshot from March 2026 (`project_structure_breakdown.md`).
- `docs/rules/mechanics.md`: which rules match documented BG3 behavior, with
  sources.
- `docs/roadmap/`: the roadmap (`roadmap.md`), what was built (`history.md`)
  and decisions (`decisions.md`).
- `docs/slices/`: a plan for each upcoming slice.
- `docs/agent/current-slice.md`: the slice in progress.
