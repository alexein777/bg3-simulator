"""Shared test helpers: scripted dice, exact roll distributions and builders."""

import os
from collections import defaultdict
from collections.abc import Callable, Iterable
from concurrent.futures import Executor, Future
from fractions import Fraction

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
from bg3sim.domain.random_source import RandomSource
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


class InlineExecutor(Executor):
    """An Executor that runs each job at once in this process, and counts them."""

    def __init__(self) -> None:
        self.submitted = 0

    def submit[**P, T](
        self, fn: Callable[P, T], /, *args: P.args, **kwargs: P.kwargs
    ) -> Future[T]:
        self.submitted += 1
        future: Future[T] = Future()
        future.set_result(fn(*args, **kwargs))
        return future


class _NeedsDraw(Exception):
    def __init__(self, low: int, high: int) -> None:
        super().__init__(f'needs a draw in [{low}, {high}]')
        self.low = low
        self.high = high


class _PrefixRandom:
    """Replays a prefix of draws, then signals which range the next draw needs."""

    def __init__(self, prefix: tuple[int, ...]) -> None:
        self._prefix = prefix
        self.ranges: list[tuple[int, int]] = []

    def randint(self, a: int, b: int) -> int:
        if len(self.ranges) == len(self._prefix):
            raise _NeedsDraw(a, b)

        self.ranges.append((a, b))
        return self._prefix[len(self.ranges) - 1]


def exact_distribution(roll: Callable[[RandomSource], int]) -> dict[int, Fraction]:
    """
    Exact probability of every result of ``roll``, found by enumerating every
    possible sequence of uniform draws. For rolls that use a bounded number of
    dice, such as a d20 test with rerolls.
    """
    distribution: dict[int, Fraction] = defaultdict(Fraction)
    pending: list[tuple[int, ...]] = [()]
    while pending:
        prefix = pending.pop()
        draws = _PrefixRandom(prefix)
        try:
            result = roll(draws)
        except _NeedsDraw as need:
            pending.extend(prefix + (v,) for v in range(need.low, need.high + 1))
            continue

        probability = Fraction(1)
        for low, high in draws.ranges:
            probability /= high - low + 1
        distribution[result] += probability

    return dict(distribution)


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
    once_per_turn_damage: Iterable[DamageComponent] = (),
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
        once_per_turn_damage=tuple(once_per_turn_damage),
    )


SNEAK_ATTACK_SOURCE = SourceRef(kind=SourceKind.CLASS_FEATURE, name='Sneak Attack')


def sneak_attack(dice: str = '2d6') -> DamageComponent:
    """Sneak Attack as once-per-turn damage (2d6 at rogue levels 3-4)."""
    return DamageComponent(
        source=SNEAK_ATTACK_SOURCE,
        pool=DicePool.from_label(dice),
        damage_type=DamageType.PIERCING,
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


def exit_worker(_: object) -> int:
    """Kill the process pool worker that runs this, as a crash would."""
    os._exit(1)


def square(value: int) -> int:
    return value * value
