"""Shared test helpers: scripted dice and small domain builders."""

from collections.abc import Iterable

from bg3sim.domain.attacks import (
    AttackBonus,
    AttackBonusRollResult,
    AttackProfile,
    AttackResult,
    AttackRollResult,
)
from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.damages import (
    DamageComponent,
    DamageContribution,
    DamageProfile,
    DamageResult,
)
from bg3sim.domain.dice import DicePool
from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.domain.turns import (
    ActionCost,
    ActionType,
    TurnBudgetSpec,
    TurnPlan,
    TurnStep,
)
from bg3sim.domain.types import DamageType, HitOutcome


class ScriptedRandom:
    """
    A RandomSource that returns a fixed sequence of values, so tests can force
    exact dice. Fails loudly when a value is outside the requested range or the
    script runs out, which also verifies how many dice a rule rolls.
    """

    def __init__(self, values: Iterable[int]) -> None:
        self._values = list(values)
        self._next = 0

    def randint(self, a: int, b: int) -> int:
        if self._next >= len(self._values):
            raise AssertionError(f'ScriptedRandom exhausted after {self._next} draws')

        value = self._values[self._next]
        if not a <= value <= b:
            raise AssertionError(
                f'Scripted value {value} at draw {self._next} is outside [{a}, {b}]'
            )

        self._next += 1
        return value

    @property
    def remaining(self) -> int:
        return len(self._values) - self._next


def source(name: str = 'Test source', kind: SourceKind = SourceKind.OTHER) -> SourceRef:
    return SourceRef(kind=kind, name=name)


def attack_profile(
    *,
    bonus: int = 5,
    pool: str | None = '1d8',
    flat: int = 3,
    damage_type: DamageType = DamageType.SLASHING,
    spec: D20TestSpec = D20TestSpec(),
    crit_min: int = 20,
    name: str = 'Test attack',
) -> AttackProfile:
    """A single-component attack: d20 + ``bonus`` to hit, ``pool`` + ``flat`` damage."""
    return AttackProfile(
        name=name,
        attack_bonus=AttackBonus.flat(bonus, source=source('Bonus')),
        damage=DamageProfile(
            components=[
                DamageComponent(
                    source=source('Weapon', SourceKind.WEAPON),
                    pool=DicePool.from_label(pool) if pool else None,
                    flat_bonus=flat,
                    damage_type=damage_type,
                )
            ]
        ),
        spec=spec,
        crit_min=crit_min,
    )


def attack_result(
    damage: int = 0,
    *,
    outcome: HitOutcome = HitOutcome.HIT,
    natural_roll: int = 10,
    damage_source: SourceRef | None = None,
    damage_type: DamageType = DamageType.SLASHING,
) -> AttackResult:
    """An already-resolved attack dealing ``damage`` from a single source."""
    contributions = (
        [
            DamageContribution(
                source=damage_source or source('Weapon', SourceKind.WEAPON),
                damage_type=damage_type,
                amount=damage,
            )
        ]
        if damage
        else []
    )
    return AttackResult(
        attack_roll_result=AttackRollResult(
            natural_roll=natural_roll,
            bonus_result=AttackBonusRollResult(),
            hit_outcome=outcome,
        ),
        damage_result=DamageResult(contributions=contributions),
    )


def action_and_bonus_action_plan() -> tuple[TurnPlan, TurnBudgetSpec]:
    """Rapier attack with the Action plus one with the Bonus Action (+8, 1d8+4)."""
    rapier = attack_profile(
        bonus=8, pool='1d8', flat=4, damage_type=DamageType.PIERCING
    )
    plan = TurnPlan(
        steps=[
            TurnStep(cost=ActionCost(ActionType.ACTION), attack=rapier),
            TurnStep(cost=ActionCost(ActionType.BONUS_ACTION), attack=rapier),
        ]
    )
    return plan, TurnBudgetSpec(actions=1, bonus_actions=1)
