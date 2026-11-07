# Architecture

Snapshot as of 2026-11-07, after the R0 clean-baseline refactor. This file
describes what exists. `docs/base_project_structure.md` is the original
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
| `domain/` | Immutable value objects, validated at construction (raise `InvalidInputError`), plus checking a plan against its budget | `Die`, `DicePool`, `PoolRoll`, `SourceRef`, `AttackBonus(Component)`, `AttackProfile`, `DamageComponent`, `DamageProfile`, `D20TestSpec`, `TurnStep`, `TurnPlan`, `TurnBudgetSpec`, `TurnResult`, the predicates (`HadHit`, `HadCrit`, `LastAttackWasCrit`, `And`, `Or`, `Not`), `validate_turn_plan`, `RandomSource` |
| `engine/` | Rule resolution. Every random draw goes through a `RandomSource` | `RNG`, `roll_d20_test`, `roll_pool`, `classify_attack_roll` (pure), `resolve_attack_roll`, `roll_damage`, `resolve_attack`, `ActionBudget`, `resolve_turn`, `simulate_turns` → `TurnsSimResult`, dice modifiers (`RerollOnceIfIn`, `RollEachDieTwiceKeepHigher`) |
| `reporting/` | Statistics over a run, plus matplotlib helpers for notebooks | `TurnSimulationMetrics.from_result()` (frozen, computed eagerly in one pass), `percentile`, `ecdf`, `running_mean`, per-source and per-type aggregates, `PlotFigure` with `plot_*` primitives |
| `scenarios/` | Reusable setups and parameter sweeps | `sweep_ac` → `list[SweepRow]`, `presets.default_turn_plan()` |
| `application/` | Use cases. Validates requests up front, builds the seeded RNG, wraps execution failures | `SimulationService.simulate_turns` and `.sweep_ac`, request and result DTOs |
| `api/` | Transport. Pydantic schemas (using the domain enums), schema-to-domain mappers, table-driven exception-to-HTTP mapping | `create_app`, `mappers.py`, `exceptions.ERROR_RESPONSES`, `GET /health`, `POST /api/v1/simulations/turns`, `POST /api/v1/simulations/sweep/ac` (sweep uses the default plan) |
| `frontend/` | Vite + React 18 + TypeScript, on one page | `features/simulations/plan.ts` (pure: defaults, validation, normalization), editor components (`TurnStepEditor`, `AttackBonusComponentRow`, `DamageComponentRow`, `SourceRefFields`, `BudgetEditor`, `PlanSummary`), `TurnSimulationForm` (state and submit), `types.ts` (mirrors the API schemas by hand) |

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

`simulate_turns(rng, plan, target_ac, n_turns, budget_spec)` calls
`resolve_turn` n times, all drawing from one RNG stream. For each turn:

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
      and never coerces silently.
   4. For an attack step, call `resolve_attack`:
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
   5. If the attack hit, its riders are spent until the turn ends (project
      rule D6: used on the first eligible hit).
3. Return `TurnResult(attacks=...)`.

**RNG draw order is part of the reproducibility contract.** The same engine
version, seed, and request give identical output.
`tests/scenarios/test_seeded_regression.py` pins seeded totals, so a rule change
that alters draw order fails it on purpose. When that happens, update the pins
in the same commit and say why.

`sweep_ac` reuses **one RNG stream across all ACs**, in the given order. The
result for AC 16 therefore depends on which ACs come before it (decision D4).

## Errors and HTTP mapping

Each layer has its own hierarchy:

- domain: `DomainError`, with `InvalidInputError` and `ValidationError`
  (→ `TurnPlanValidationError`)
- engine: `EngineError`
- reporting: `ReportingError`
- scenarios: `ScenarioError`
- application: `ApplicationError`, with `UseCaseValidationError` and
  `UseCaseExecutionError`

`SimulationService` checks n_turns, the AC values, and plan-vs-budget **before**
executing, raising `UseCaseValidationError`. Only failures during execution
become `UseCaseExecutionError`.

| Raised | HTTP | `error.code` |
|---|---|---|
| Pydantic schema failure, including unknown enum values or fields | 422 | FastAPI default body |
| `InvalidInputError` (domain constructors, dice labels) | 422 | `invalid_input` |
| Domain `ValidationError` (if one escapes) | 422 | `validation_error` |
| `UseCaseValidationError` (bad parameters, plan over budget) | 422 | `use_case_validation_error` |
| `UseCaseExecutionError` | 500 | `use_case_execution_error` |

## Commands (verified 2026-11-07)

Backend (venv at `./env`, Python 3.12.3). Every check below passes clean:

```bash
./env/bin/pytest                                          # 232 tests
./env/bin/pytest --cov=bg3sim --cov-report=term-missing   # 100% branch coverage; gate is 95%
./env/bin/ruff check .                                    # lint (notebooks/ excluded)
./env/bin/ruff format --check .                           # format (single quotes)
./env/bin/mypy                                            # strict on src/, test bodies checked
./env/bin/uvicorn bg3sim.api.app:app --reload --port 8000 --app-dir src
```

Frontend (Node 22, npm 10). Type-checking writes nothing into the repo, because
build info goes to `node_modules/.tmp`:

```bash
cd frontend
npm run typecheck   # tsc -b over tsconfig.app.json (src) and tsconfig.node.json (vite config)
npm run test        # vitest: 16 tests
npm run build       # typecheck + vite build to dist/ (gitignored)
```

## Testing conventions

- `tests/` is a package that mirrors `src/bg3sim/<layer>/`. Shared helpers live
  in `tests/support.py`.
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
- Frontend: pure logic in `plan.ts` gets unit tests. Components are tested
  through Testing Library with `fetch` stubbed.

## Performance (measured 2026-11-07, default single-attack plan)

| Turns | Pre-refactor, idle machine | Refactored vs pre-refactor, same load |
|---|---|---|
| 10,000 (API default) | simulate 0.09 s, metrics 0.02 s, 20 MB RSS | — |
| 100,000 | simulate 1.1 s, metrics 0.3 s, 72 MB RSS | simulate within noise (5.6–7.4 s vs 6.3–7.8 s); metrics about 3× faster (0.4–0.6 s vs 1.4–1.6 s) |

The second column was measured while the WSL host was heavily loaded, so only
the relative comparison means anything. Metrics got faster because per-turn
damage is now computed once instead of once per statistic.

Every `TurnResult` is kept in memory. The API allows up to 2,000,000
iterations, which extrapolates to tens of seconds and more than 1 GB for
multi-attack plans (backlog).
