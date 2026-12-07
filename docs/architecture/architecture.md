# Architecture

Snapshot as of 2026-11-07, after the R0 clean-baseline refactor. This file
describes what exists. `docs/architecture/base_project_structure.md` is the original
*aspirational* template, and several files it lists (`stats.py`,
`combatants.py`, `cli/`) don't exist.

## What the product is

A **Monte Carlo damage-per-round (DPR) analyzer for Baldur's Gate 3 builds**.

You describe one turn as a `TurnPlan`: ordered attack steps with action costs,
attack bonus, damage components, roll mode, crit range, and dice modifiers. The
engine resolves N independent turns against a target AC with a seeded RNG. It
reports the damage distribution (mean, median, stddev, p90, p95, max) and the
attack rates (hit, crit, miss, natural 1, zero-damage turns).

AC sweeps and build-vs-build comparison run in
`notebooks/rogue_vs_fighter.ipynb`. The web UI builds a plan and simulates it
against one AC.

**Not modeled:** HP, encounters, multi-round state, positioning, reactions,
saving throws or spells, resistances, conditions, initiative.

## Layers and dependency direction

```
api (FastAPI) ─► application ─► scenarios ─► reporting ─► engine ─► domain
frontend (React) ──HTTP──► api
notebooks ─► scenarios / reporting / engine / domain (direct library use)
```

Dependencies only point right. `domain` imports nothing from other layers.
Randomness enters through the `RandomSource` protocol
(`domain/random_source.py`), and `engine.rng.RNG` is its seeded
implementation.

| Package | Responsibility | Key items |
|---|---|---|
| `domain/` | Immutable value objects, validated at construction (raise `InvalidInputError`), plus checking a plan against its budget | `Die`, `DicePool`, `PoolRoll`, `SourceRef`, `AttackBonus(Component)`, `AttackProfile`, `DamageComponent`, `DamageProfile`, `DamageDefenses`, `D20TestSpec`, `TurnStep`, `TurnPlan`, `TurnBudgetSpec`, `TurnResult`, the predicates (`HadHit`, `HadCrit`, `LastAttackWasCrit`, `And`, `Or`, `Not`), `validate_turn_plan`, `RandomSource` |
| `engine/` | Rule resolution. Every random draw goes through a `RandomSource` | `RNG`, `roll_d20_test`, `roll_pool`, `classify_attack_roll` (pure), `resolve_attack_roll`, `roll_damage`, `defend_attack` / `apply_defenses` / `damage_taken` (target defenses, pure), `resolve_attack`, `resolve_save` / `halve_on_save` (saving throws), `ActionBudget`, `resolve_turn`, `simulate_turns` → `TurnsSimResult` (keeps every turn) and `iter_turns` (the same turns, one at a time; inputs checked once, up front), `roll_pool_total`, dice modifiers (`RerollOnceIfIn`, `RollEachDieTwiceKeepHigher`) |
| `reporting/` | Statistics over a run, plus matplotlib helpers for notebooks | `TurnStats` (running totals, fed one turn at a time; keeps one int per turn), `TurnSimulationMetrics.from_result()` (frozen; computed through `TurnStats`, so both give identical numbers), `percentile`, `ecdf`, `running_mean`, per-source and per-type aggregates, `PlotFigure` with `plot_*` primitives |
| `scenarios/` | Reusable setups and parameter sweeps | `sweep_ac` (one shared RNG stream; the notebook uses it) → `list[SweepRow]` with the full results; `sweep_ac_seeded` (a fresh `RNG(seed)` per AC; the API uses it; optional `executor` to run ACs in parallel) → `list[AcMetricsRow]`, metrics only; `presets.default_turn_plan()` |
| `application/` | Use cases. Validates requests up front, builds the seeded RNG, folds the turns into `TurnStats`, wraps execution failures | `SimulationService(sweep_executor=None)` with `.simulate_turns` and `.sweep_ac`, request and result DTOs |
| `api/` | Transport. Pydantic schemas (using the domain enums), schema-to-domain mappers, table-driven exception-to-HTTP mapping, and the sweep's process pool | `create_app(sweep_workers=None)` (the lifespan keeps a spawn-context `ProcessPoolExecutor` of `BG3SIM_WORKERS` processes, by default one per CPU, in `app.state.sweep_executor`; `1` means no pool), `mappers.py` (incl. named `dice_modifiers` → BG3-ordered modifiers), `exceptions.ERROR_RESPONSES`, `GET /health`, `POST /api/v1/simulations/turns` (accepts `once_per_turn_damage`; returns `damage_by_source`), `POST /api/v1/simulations/sweep/ac` (accepts `plan`/`budget_spec` like `/turns`, otherwise the default plan; `ac_values` from 1 to 40, at most 40 of them; a row equals `/turns` at that AC with the same seed and iterations) |
| `frontend/` | Vite + React 18 + TypeScript, on one page. A **build editor**: the user describes a BG3 character, and the frontend compiles it into a turn plan | `api/` (`client.ts`, `types.ts` mirroring the API schemas by hand); `features/build/` pure TS model: `rules.ts`, `weapons.ts` (catalog), `spells.ts` (the spell catalog, every entry in one data shape: cantrips grow by character level, leveled spells by slot, Chromatic Orb has damage type variants, and save spells (`save`) resolve with `spellSaveAt` into a `SpellSave`; `spellAttackAt` resolves an entry, and `customSpellAttack` a custom spell typed by the user, into a `SpellAttack` in plain numbers, which `compile.ts` compiles without knowing the spell; `SpellSave` and `customSpellSave` are the same for saving-throw spells, compiled to a `save` step), `model.ts` (types and pure transitions), `compile.ts` (build → request, plus the summary line), `validate.ts` (blocking issues), `presets.ts`, `acChart.ts` (which ACs to chart, the sweep request, the chartable statistics `CHART_STATS`, chart geometry), `runs.ts` (`RunRecord`, the pinned build A as a `Baseline`, `baselineNeedsRun`, `swapWithBaseline`), `storage.ts` (what `localStorage` keeps under `bg3-simulator`, versioned; every value read back is validated against what the editor can produce; missing fields get defaults; unreadable data is copied to `bg3-simulator.unreadable` before it's overwritten), `report.ts` (the downloadable report: its file name, the embedded `<script type="application/json">` data with `<` escaped, and the download), `renderReport.tsx` (lazy-loaded on the first download: `renderToStaticMarkup` of `RunReport` with `styles.css` and `report.css` inlined, plus the CSS-only tab rules); `features/build/components/` panels (`SavedBuilds`, `CharacterPanel`, `EquipmentPanel`, `TurnPanel` + `AttackCard`, `TargetPanel`, `RunPanel`, `ResultsPanel` + `AcChart` (both draw with `ChartSvg`), `ApiStatus`, and `RunReport`, the static report document) under `BuildSimulator` (state, restored from storage at startup and autosaved on every change; a run is `/turns` for B, then for a pinned A when its request changed, then each one's `/sweep/ac` chart); `components/ui/` primitives (`NumberStepper`, `SegmentedControl`, `SelectField`, `ToggleField`, `Panel`) |

### Value-object conventions

- Domain objects are `@dataclass(frozen=True, slots=True)`. Invariants are
  checked in `__post_init__`.
- Collection fields accept any sequence or collection and are stored as tuples
  or frozensets. Frozen really means frozen, and a validated "non-empty" can't be
  emptied afterwards.
- Derived values are properties, never stored copies. Examples:
  `DamageResult.total`, `AttackBonusRollResult.total`, and
  `DamageComponent.dice_modifiers`.

## Resolution pipeline (authoritative order)

`simulate_turns(rng, plan, target_ac, n_turns, budget_spec, defenses,
save_bonuses)` calls `resolve_turn` n times, all drawing from one RNG stream.
`defenses` (the target's resistances, vulnerabilities and immunities) is
optional, and none by default. `save_bonuses` (the target's bonus to each
saving throw) is +0 to each by default. For each turn:

1. Reject `target_ac <= 0`, then call `validate_turn_plan`. The unconditional
   ACTION and BONUS_ACTION costs must fit the budget. FREE and conditional steps
   aren't counted.
2. Go through the steps in order:
   1. Skip the step if its `condition` is false for the attacks made so far this
      turn.
   2. If the step is unaffordable, skip it when it's conditional. Otherwise
      raise `TurnResolutionInvariantError`, a guard that validation makes
      unreachable.
   3. Pay the cost with `ActionBudget.pay`, which raises on an unaffordable cost
      and never coerces silently. It's paid once per step, whatever the step's
      `attack_count`.
   4. For an attack step, call `resolve_attack` `attack_count` times in a row
      (1 by default; e.g. 3 for three Eldritch Blast beams). Each roll is its
      own attack in the `TurnResult`:
      1. `roll_d20_test`: roll a d20; for advantage or disadvantage, roll a
         second one. With Halfling Luck, a die that shows a 1 is rerolled once
         before the next die is rolled, and the new value is kept.
      2. `roll_attack_bonus`: each component adds its flat value, then rolls its
         dice in order.
      3. `classify_attack_roll`: a natural 1 is a MISS, a natural roll ≥
         `crit_min` is a CRIT, a total ≥ AC is a HIT, anything else is a MISS.
      4. `roll_damage`: a MISS rolls nothing. Otherwise each component rolls its
         pool with its modifiers, a second time on a CRIT, then adds its flat
         bonus once. Then the attack's unspent once-per-turn riders (for
         example Sneak Attack) roll under the same rules. Contributions keep
         their `SourceRef` and damage type.
      5. `defend_attack` (`engine/defenses.py`), only if the target has
         defenses. It rolls nothing, so the dice never change. The attack's own
         damage is one instance, and each rider is another. Within an instance,
         each damage type's total is halved (rounded down), doubled or zeroed.
         The rolled contributions stay, and one contribution per changed type
         is added, from a `CONDITION` source such as "Resistance: piercing",
         holding the change. So the breakdown still adds up.
   5. If the attack hit, its riders are spent until the turn ends (project
      rule D6: used on the first eligible hit).
   6. For a save step (S11a), call `resolve_save` (`engine/saves.py`) once,
      with the target's bonus for the save's ability:
      1. `roll_d20_test` with the save's `spec`: the target's advantage,
         disadvantage and Halfling Luck.
      2. The save succeeds when d20 + bonus ≥ DC. Natural 1s and 20s aren't
         special.
      3. A success that takes no damage rolls nothing more. Otherwise
         `roll_damage` rolls as for a HIT: never a crit, and no riders.
      4. `halve_on_save`, on a success that halves: each damage type's total
         is halved (rounded down). A `CONDITION` row per type ("Successful
         save: fire") holds the change.
      5. `apply_defenses` on the whole damage as one instance, if the target
         has defenses: after the save (D17).
3. Return `TurnResult(attacks=..., saves=...)`. Conditions and `had_hit` look
   at attacks only, so a failed save is not a hit.

**RNG draw order is part of the reproducibility contract.** The same engine
version, seed, and request give identical output.
`tests/scenarios/test_seeded_regression.py` pins seeded totals, so a rule change
that alters draw order fails it on purpose. When that happens, update the pins
in the same commit and say why.

`scenarios.sweep_ac` reuses **one RNG stream across all ACs**, in the given
order, so its result for AC 16 depends on which ACs come before it. The notebook
relies on this, and the seeded regression test pins it. The API's sweep uses
`sweep_ac_seeded` instead (decision D4): every AC starts a fresh `RNG(seed)`, so
a row doesn't depend on the other ACs and equals a `/turns` run at that AC.

Because no AC depends on another, the API simulates a sweep's ACs in parallel,
in the app's process pool. The rows are the same as in-process: the tests
compare a real pool against the serial sweep. Each worker returns only its AC's
metrics, because pickling a full 10,000-turn result (3.6 MB) takes longer than
simulating it. A single `/turns` run still uses one process.

## Errors and HTTP mapping

Each layer has its own hierarchy:

- domain: `DomainError`, with `InvalidInputError` and `ValidationError`
  (→ `TurnPlanValidationError`)
- engine: `EngineError`
- reporting: `ReportingError`
- scenarios: `ScenarioError`
- application: `ApplicationError`, with `UseCaseValidationError`,
  `UseCaseExecutionError` and `UseCaseUnavailableError`
- API (server capacity, L1): `RetryLaterError`, with `RateLimitedError` and
  `ServerBusyError` (`api/throttle.py`)

`SimulationService` checks n_turns, the AC values, plan-vs-budget and the
request limits (`RequestLimits`, L1, including the turn's cost, L1b) **before** executing, raising
`UseCaseValidationError`. Only failures during execution become
`UseCaseExecutionError`, except a crashed sweep worker, which is
`UseCaseUnavailableError`: the pool has replaced itself, so a retry works.

Errors worth retrying carry `retry_after` (seconds); the handler sends it as a
`Retry-After` header, which CORS exposes to the app.

| Raised | HTTP | `error.code` |
|---|---|---|
| Pydantic schema failure, including unknown enum values or fields | 422 | FastAPI default body |
| `InvalidInputError` (domain constructors, dice labels) | 422 | `invalid_input` |
| Domain `ValidationError` (if one escapes) | 422 | `validation_error` |
| `UseCaseValidationError` (bad parameters, plan over budget, over a request limit) | 422 | `use_case_validation_error` |
| A body over `BG3SIM_MAX_BODY_BYTES` (`BodySizeLimit`, before parsing) | 413 | `request_too_large` |
| `UseCaseExecutionError` | 500 | `use_case_execution_error` |
| `RateLimitedError` (a client over its requests per minute) | 429 + `Retry-After` | `rate_limited` |
| `ServerBusyError` (no simulation slot within the queue time) | 503 + `Retry-After: 5` | `server_busy` |
| `UseCaseUnavailableError` (a sweep worker died; the pool was replaced) | 503 + `Retry-After: 1` | `service_unavailable` |

## Server limits and the result cache (L1, L1b, L2; `api/settings.py`)

A simulation request goes through, in order:

0. **The body's size** (`BodySizeLimit` in `api/body_limit.py`, L1b): the
   body is read up to `BG3SIM_MAX_BODY_BYTES` before anything parses it;
   over it, a 413. The app's largest request is about 48 KB (a test in
   `compile.test.ts` keeps it under 64 KB).
1. **The client's rate limit** (`limit_rate` in `api/dependencies.py`, a
   one-minute sliding window per address, `RateLimiter`). Cached answers
   count too. Behind a trusted proxy, the address is the last one in
   `X-Forwarded-For` the proxy didn't add (`client_address`).
2. **The result cache** (`serve` in `api/result_cache.py`, L2): a seeded
   request's answer is kept per route, keyed by a hash of the route and the
   request's JSON. A repeat is answered from memory, without a slot.
   Unseeded requests and failures are never cached.
3. **On a miss, one of the server's simulation slots** (`ConcurrencyGate`),
   held while it simulates. A request waits at most `BG3SIM_QUEUE_SECONDS`
   for one.
4. **The service's request limits** (`RequestLimits`), then the simulation.
   One of them is the turn's estimated cost (L1b): `TurnWork.of(plan)`
   counts, over every roll of a turn, its attack rolls and saves, to-hit and
   damage parts, and dice, and which take Great Weapon Fighting or Savage
   Attacker. `cost` weighs them in estimated microseconds a turn (weights in
   `application/limits.py`, measured 2026-12-07; it errs high, at 1.0–1.5×
   the measured time). Over `BG3SIM_MAX_TURN_COST` (500), a 422 says how
   far over it is and what to remove. Counts alone couldn't do this: a part
   costs about 1 µs, or about 4.5 µs when its dice take those modifiers.

`/health` is not limited. All state is in memory, which holds because the API runs as one
process (L3 keeps it that way); parallelism comes from the sweep pool
(`SweepPool`, which replaces itself if a worker dies). The variables and their
defaults are in `api/settings.py`'s docstring and the README.

**Deployed (L3):** Caddy serves the built app and forwards `/api/*` and
`/health` to the API, both in containers (`deploy/`). The API trusts
`X-Forwarded-For` only from Caddy's fixed address (`172.30.53.10`), so step 1
keys on the visitor. The runbook is
[`docs/operations/deploy.md`](../operations/deploy.md).

## Commands

Backend (verified 2026-12-06). Run every check in the locked environment
(`.venv`, from `uv.lock`), exactly as CI does. The older `./env` virtualenv
had drifted from the lock (mypy 1.19 against 2.4, Starlette 0.52 against
1.10), so it passed a type error CI caught.

```bash
uv sync --locked --extra dev                                          # once, and after uv.lock changes
uv run --locked --extra dev ruff check .                              # lint (notebooks/ excluded)
uv run --locked --extra dev ruff format --check .                     # format (single quotes)
uv run --locked --extra dev mypy                                      # strict on src/, test bodies checked
uv run --locked --extra dev pytest --cov --cov-report=term-missing    # 493 tests, 100% branch coverage; gate is 95%
uv run --locked --extra dev uvicorn bg3sim.api.app:app --reload --reload-dir src --port 8000 --app-dir src
```

Frontend (Node 22, npm 10; verified 2026-11-08). Type-checking writes nothing into the repo, because
build info goes to `node_modules/.tmp`:

```bash
cd frontend
npm run typecheck   # tsc -b over tsconfig.app.json (src) and tsconfig.node.json (vite config)
npm run test        # vitest: 127 tests
npm run build       # typecheck + vite build to dist/ (gitignored)
```

## Testing conventions

- `tests/` is a package that mirrors `src/bg3sim/<layer>/`. Shared helpers live
  in `tests/support.py`.
- Frontend tests use jsdom's real `localStorage`, cleared after every test
  (`src/test/setup.ts`).
- Report tests render the real HTML string and parse it with `DOMParser`.
  Parsed documents have no window, so assert on `textContent`, not jest-dom
  matchers. jsdom's `Blob` has no `text()`; use `src/test/blobText.ts`.
- **Rule tests force exact dice with `ScriptedRandom`.** It replays a fixed
  sequence and fails if the sequence runs out or a value falls out of range, so
  tests also check *how many* dice a rule rolls.
- Turn-orchestration tests (`tests/engine/test_turn.py`) replace
  `resolve_attack` with canned results. Attack rules are tested separately.
- API tests:
  - transport-level tests swap in a typed `RecordingSimulationService`;
  - end-to-end tests run the real service with the same JSON shape the
    frontend sends.
- Statistical checks use fixed seeds and assert ordering or bounds, never exact
  frequencies.
- Frontend:
  - every build rule in `compile.ts` and `validate.ts` has a unit test, and
    so do the model's transitions;
  - components are tested through Testing Library with `fetch` stubbed. The
    main test drives the whole `BuildSimulator`.
- **Frontend-backend contract:** `frontend/src/features/build/fixtures/thief-rogue-4.request.json`
  is the compiled Thief Rogue example, written out by hand.
  - `compile.test.ts` checks that compile produces exactly this request.
  - `tests/api/test_frontend_contract.py` posts it to the real API and pins
    the seeded totals. Without Sneak Attack, it rolls exactly like the old
    hand-built quickstart. Swept through `/sweep/ac`, its AC 16 row matches
    the single run exactly, which is the damage-vs-AC chart's contract.

## Performance

### Cost per click (measured 2026-12-06, L2)

- **Setup:**
  - `scripts/measure_click.py` against the API with `BG3SIM_WORKERS=2`,
    pinned to two CPUs on separate cores (`taskset -c 0,2`), approximating a
    2-vCPU server; the rate limit off; this laptop idle;
  - a click is what the app sends: the run, then its 13–14 AC chart at up to
    10,000 turns per AC.
- **Without the cache** (before L2):

| Example | Quick | Standard | Precise |
|---|---|---|---|
| Thief Rogue 4 (3 attacks, Sneak Attack) | 0.21 s | 1.68 s | 3.92 s |
| Agonising Warlock 5 (2 beams) | 0.10 s | 0.91 s | 2.04 s |
| Warlock 5 + Fireball (beams and a save) | 0.22 s | 2.35 s | 4.00 s |

- **With the cache:**
  - the same click again takes 0.00–0.01 s;
  - a Precise click after a Standard one reuses the Standard chart (the
    same 10,000 turns per AC), so it costs only its run: 1.5–2.7 s.
- **Capacity:** the chart uses both workers, so a first Standard click is
  about 4.5 CPU-seconds. Two CPUs serve about 25 new Standard clicks a
  minute, or half that with A pinned.
- **Decision:** charts stay at 10,000 turns per AC (D9).
- **Heavier turns** (L1b, 2026-12-07, one process): the examples cost
  12–29 µs a turn; a Fighter 12 with Action Surge, Bless, Hunter's Mark, GWM
  and two bonuses, 129 µs; two custom spells of 10 rolls of 20d12, 226 µs.
  At the turn-cost cap (500), a Precise run is about 50 s of CPU and a chart
  about 65 CPU-seconds, about 35 s on two workers. Before L1b, a turn had no
  bound.
- **Caveat:** laptop cores aren't a server's. Rerun the script on the real
  server at launch (L5).

### Cost per click on the server (measured 2026-12-07, L5)

- **Setup:** `scripts/measure_click.py https://bg3simulator.com`, run on
  the server itself (Hetzner, 2 vCPU x86, `BG3SIM_WORKERS` default), through
  Caddy and TLS, the rate limit off for the run, the cache empty.
- **Results:** each Precise click came after the Standard one, so it reused
  the chart and cost only its run.

| Example | Quick | Standard | Precise (run only) |
|---|---|---|---|
| Thief Rogue 4 | 0.34 s | 2.46 s | 3.44 s |
| Agonising Warlock 5 | 0.17 s | 1.29 s | 1.80 s |
| Warlock 5 + Fireball | 0.24 s | 2.10 s | 2.72 s |

- A repeated click took 0.01–0.04 s (the cache).
- **Compared with the laptop:** Precise runs take 1.2–1.3× as long as the
  laptop's 1.5–2.7 s, and Standard clicks 0.9–1.5×. Allow 1.5×.
- **The turn-cost cap:** the cost estimate is 1.0–1.5× the laptop's time,
  so at the cap of 500 a Precise run could take 43–75 s on the server.
  That's past Caddy's 60 s `response_header_timeout`: the visitor would get
  an error while the run still held a slot. So the server sets
  `BG3SIM_MAX_TURN_COST=300` in `deploy/.env`: 26–45 s at the cap. The
  heaviest realistic turn measured, a Fighter 12 at 129 µs, stays well
  under it.

### Engine (measured 2026-11-07, default single-attack plan)

| Turns | Pre-refactor, idle machine | Refactored vs pre-refactor, same load |
|---|---|---|
| 10,000 (API default) | simulate 0.09 s, metrics 0.02 s, 20 MB RSS | — |
| 100,000 | simulate 1.1 s, metrics 0.3 s, 72 MB RSS | simulate within noise (5.6–7.4 s vs 6.3–7.8 s); metrics about 3× faster (0.4–0.6 s vs 1.4–1.6 s) |

The second column was measured while the WSL host was heavily loaded, so only
the relative comparison means anything. Metrics got faster because per-turn
damage is now computed once instead of once per statistic.

**AC sweep, serial vs process pool** (2026-11-08):

- Workload: the Thief Rogue's 3-attack plan over HTTP, at the chart's 13 ACs,
  on an i5-1335U laptop under WSL2 (12 vCPUs).

| Turns per AC | `BG3SIM_WORKERS=1` | 6 workers | 12 workers (default) |
|---|---|---|---|
| 1,000 | 1.9–2.1 s | 0.9–1.6 s | 1.0–1.5 s |
| 10,000 | 21–30 s | 14.5–14.7 s | 10.9–12.4 s |

- The gain is about 2x, not 12x. Only 2 of the chip's 10 cores are
  performance cores, and all-core clocks drop under load.
- Before P2, a single 10,000-turn run took about 1.5 s, so a 3-attack turn
  cost 140–200 µs. The same dice as bare Python ints take 11 µs, so the cost
  was in per-roll objects, with no single hotspot.
- The `--reload` dev server watches the whole repo unless given
  `--reload-dir src`. Watching the whole repo, `node_modules` and both venvs
  included, costs about 75% of a core all the time; with `--reload-dir src`
  it's about 1%.

**Engine hot path (P2, 2026-11-08).** Seeded outputs are unchanged.
Measured with paired, alternating runs: a long-lived process per version and
the same request back to back, because this laptop's speed drifts too much for
before-and-after runs.

| Path, Thief Rogue fixture | Before P2 (median) | After P2 (median) | Speedup (median of 12 pairs) |
|---|---|---|---|
| `/turns` service, 10,000 turns at AC 16 | 2,143 ms | 1,034 ms | 2.0x |
| One sweep AC, 10,000 turns at AC 22 | 1,529 ms | 991 ms | 1.5x |
| HTTP: 13 ACs × 10,000, 12 workers | 9.3–11.1 s | 5.8–8.6 s | about 1.5x |

Over HTTP on the live dev server, a Standard run shows its headline after
about 1 s. The chart, 10,000 turns at each of 13 ACs, follows 4.7–6.9 s later.
At Quick it's 0.1 s, then 0.85 s.

Where the time went:

1. **Keeping every turn.** The API's runs now fold turns into `TurnStats` as
   they're made, instead of keeping every `TurnResult`. With every turn kept,
   per-turn cost grew with run length (61, 82 and 121 µs per turn at 2k, 10k
   and 50k turns, GC off), and the garbage collector rescanned the growing
   heap (82 → 108 µs at 10k, GC on).
2. **Python-level hashing of `SourceRef`** (the dataclass `__hash__` plus
   `Enum.__hash__`) for the per-source totals. `TurnStats` keys by object id
   and merges equal sources at the end.
3. **Per-turn and per-roll overhead:**
   - the plan was revalidated on every turn;
   - `TurnResult` was rebuilt after every attack;
   - `dataclasses.replace` ran in `ActionBudget.pay`;
   - generator sums;
   - a `PoolRoll` was built only to read its total;
   - `random.randint` was called where `randrange(a, b + 1)` does the same.

A 3-attack turn now makes about 148 Python calls, down from about 290. About
15% of the time is still in `random.randrange`. Skipping it would mean the
private `_randbelow`, so it stays.

The API keeps one int per turn (about 8 bytes), so 2,000,000 iterations need
about 16 MB, not more than 1 GB. They still take minutes (#11). The notebook's
`simulate_turns` keeps every turn, as its plots need them. If a sweep worker
dies, for example killed by the OS, that sweep fails with a 500, and so do
later sweeps until the server restarts (#18).
