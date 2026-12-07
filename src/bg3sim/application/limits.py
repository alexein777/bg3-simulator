"""
Caps on what one API request may ask the simulator to do (roadmap L1, L1b).
They protect a shared server: the engine itself has no limits, so a notebook
can simulate as many turns as it likes.
"""

from collections.abc import Iterable
from dataclasses import dataclass

from bg3sim.domain.attacks import AttackBonusComponent
from bg3sim.domain.damages import DamageComponent
from bg3sim.domain.turns import TurnPlan

# What a turn costs to simulate, in estimated microseconds, by what it rolls
# (L1b). Measured on the reference laptop (i5-1335U, one process) on
# 2026-12-07; the estimate errs high, at 1.0-1.5x the measured time. A part
# or a die whose dice take Great Weapon Fighting or Savage Attacker costs the
# extra MODIFIED_* on top: those dice are rerolled or rolled twice.
TURN_COST = 3.0
ROLL_COST = 2.5
PART_COST = 1.0
MODIFIED_PART_COST = 3.5
DIE_COST = 0.2
MODIFIED_DIE_COST = 0.5


@dataclass(frozen=True, slots=True)
class RequestLimits:
    """
    The largest run and chart one request may ask for. The defaults cover
    everything the app sends: Precise runs are 100,000 turns, and a chart is
    13–14 ACs at up to 10,000 turns each (decision D9).

    ``max_turn_cost`` caps one turn's estimated cost (``TurnWork.cost``). The
    default is about twice that of the heaviest real builds measured (L1b),
    and 15-40 times the examples'.
    """

    max_turns: int = 100_000
    max_sweep_turns: int = 10_000
    max_sweep_acs: int = 20
    max_turn_cost: int = 500

    def __post_init__(self) -> None:
        for name in ('max_turns', 'max_sweep_turns', 'max_sweep_acs', 'max_turn_cost'):
            if getattr(self, name) < 1:
                raise ValueError(f'{name} must be at least 1')


@dataclass(frozen=True, slots=True)
class TurnWork:
    """
    What one turn of a plan rolls, counted on every roll: its attack rolls and
    saves, their to-hit and damage parts, and those parts' dice. ``modified_*``
    counts the parts and dice that take dice modifiers. A step's once-per-turn
    damage (Sneak Attack) is counted on each of its rolls, as it may land on
    any of them.
    """

    rolls: int = 0
    parts: int = 0
    dice: int = 0
    modified_parts: int = 0
    modified_dice: int = 0

    @classmethod
    def of(cls, plan: TurnPlan) -> 'TurnWork':
        work = cls()
        for step in plan.steps:
            if step.attack is not None:
                attack = step.attack
                parts: tuple[AttackBonusComponent | DamageComponent, ...] = (
                    *attack.attack_bonus.components,
                    *attack.damage.components,
                    *attack.once_per_turn_damage,
                )
                work = work._plus(step.attack_count, parts)
            elif step.save is not None:
                work = work._plus(1, step.save.damage.components)
        return work

    def _plus(
        self, rolls: int, parts: Iterable[AttackBonusComponent | DamageComponent]
    ) -> 'TurnWork':
        dice = modified_parts = modified_dice = n_parts = 0
        for part in parts:
            n_parts += 1
            count = part.pool.count if part.pool is not None else 0
            dice += count
            if isinstance(part, DamageComponent) and part.applied_modifiers:
                modified_parts += 1
                modified_dice += count
        return TurnWork(
            rolls=self.rolls + rolls,
            parts=self.parts + rolls * n_parts,
            dice=self.dice + rolls * dice,
            modified_parts=self.modified_parts + rolls * modified_parts,
            modified_dice=self.modified_dice + rolls * modified_dice,
        )

    @property
    def cost(self) -> float:
        """The estimated time to simulate one turn, in microseconds."""
        return (
            TURN_COST
            + ROLL_COST * self.rolls
            + PART_COST * self.parts
            + MODIFIED_PART_COST * self.modified_parts
            + DIE_COST * self.dice
            + MODIFIED_DIE_COST * self.modified_dice
        )
