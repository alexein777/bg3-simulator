bg3-sim/
├─ pyproject.toml
├─ README.md
├─ LICENSE
├─ .gitignore
├─ .python-version                     # optional (pyenv)
├─ .env.example                        # optional
├─ ruff.toml                           # or in pyproject.toml
├─ pytest.ini                          # or in pyproject.toml
├─ mypy.ini                            # or in pyproject.toml
├─ scripts/
│  ├─ run_sim.py                        # quick CLI entry (thin wrapper)
│  ├─ profile_sim.py                    # performance profiling
│  └─ export_report.py                  # export json/csv/png/pdf
├─ notebooks/                           # exploratory only (never core logic)
│  └─ dpr_scratch.ipynb
├─ data/
│  ├─ raw/                              # optional (build presets, logs)
│  └─ presets/                          # curated build/gear/enemy presets
├─ outputs/
│  ├─ figures/
│  ├─ reports/
│  └─ cache/
├─ src/
│  └─ bg3sim/
│     ├─ __init__.py
│     ├─ config/
│     │  ├─ __init__.py
│     │  └─ settings.py                 # global knobs: seed default, precision, etc.
│     ├─ domain/                        # “pure” game concepts (no random, no IO)
│     │  ├─ __init__.py
│     │  ├─ types.py                    # enums/aliases (DamageType, AdvantageState...)
│     │  ├─ dice.py                     # dice primitives (d20, NdM, rerolls)
│     │  ├─ stats.py                    # ability mods, proficiency, crit rules...
│     │  ├─ combatants.py               # Character, Enemy, conditions
│     │  ├─ attacks.py                  # AttackProfile (to-hit, riders, crit config)
│     │  ├─ effects.py                  # on-hit, on-crit, on-save effects
│     │  ├─ resources.py                # spell slots, charges, once/turn logic
│     │  └─ rulesets.py                 # patch/difficulty toggles (if needed)
│     ├─ engine/
│     │  ├─ __init__.py
│     │  ├─ rng.py                      # seeded RNG wrapper + reproducibility
│     │  ├─ resolution.py               # hit/crit/save resolution mechanics
│     │  ├─ damage.py                   # damage application: resist/vuln/immune
│     │  ├─ turn.py                     # action economy model (actions/bonus/etc.)
│     │  ├─ simulation.py               # Monte Carlo runner + batching
│     │  └─ analytics.py                # exact math for simple cases (closed form)
│     ├─ scenarios/
│     │  ├─ __init__.py
│     │  ├─ presets.py                  # reusable setups (build vs AC table etc.)
│     │  └─ sweep.py                    # parameter sweeps (AC 10..25, uptime %...)
│     ├─ reporting/
│     │  ├─ __init__.py
│     │  ├─ metrics.py                  # DPR/DPS, hit%, crit%, percentiles
│     │  ├─ tables.py                   # dataframe builders
│     │  ├─ plots.py                    # matplotlib-only plotting utilities
│     │  └─ export.py                   # csv/json/png saving
│     ├─ cli/
│     │  ├─ __init__.py
│     │  └─ main.py                     # argparse/typer entrypoint (thin)
│     └─ util/
│        ├─ __init__.py
│        ├─ validation.py               # input validation
│        └─ memo.py                     # caching/memoization helpers
├─ tests/
│  ├─ conftest.py
│  ├─ unit/
│  │  ├─ test_dice.py
│  │  ├─ test_hit_crit.py
│  │  ├─ test_saves.py
│  │  └─ test_damage_types.py
│  ├─ integration/
│  │  ├─ test_dpr_sweep.py
│  │  └─ test_build_presets.py
│  └─ golden/
│     └─ expected_reports/              # snapshot outputs for regressions
└─ docs/
   ├─ design.md                         # core architecture + decisions
   ├─ mechanics.md                      # “facts vs assumptions” for BG3 rules
   ├─ validation.md                     # how you verified mechanics
   └─ roadmap.md
