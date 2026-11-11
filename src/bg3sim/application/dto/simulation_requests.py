from collections.abc import Sequence
from dataclasses import dataclass, field

from bg3sim.domain.defenses import DamageDefenses
from bg3sim.domain.saves import SaveBonuses
from bg3sim.domain.turns import TurnBudgetSpec, TurnPlan


@dataclass(frozen=True, slots=True)
class TurnSimulationRequest:
    plan: TurnPlan
    target_ac: int
    n_turns: int
    seed: int | None = None
    budget_spec: TurnBudgetSpec = field(default_factory=TurnBudgetSpec)
    defenses: DamageDefenses = field(default_factory=DamageDefenses)
    save_bonuses: SaveBonuses = field(default_factory=SaveBonuses)


@dataclass(frozen=True, slots=True)
class AcSweepRequest:
    plan: TurnPlan
    ac_values: Sequence[int]
    n_turns: int
    seed: int | None = None
    budget_spec: TurnBudgetSpec = field(default_factory=TurnBudgetSpec)
    defenses: DamageDefenses = field(default_factory=DamageDefenses)
    save_bonuses: SaveBonuses = field(default_factory=SaveBonuses)
