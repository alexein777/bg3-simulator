"""
Saving throws: effects the target rolls against instead of an attack roll
(BG3 rules, see docs/rules/mechanics.md, "Saving throws").
"""

from dataclasses import dataclass
from enum import Enum

from bg3sim.domain.d20 import D20TestSpec
from bg3sim.domain.damages import DamageProfile, DamageResult
from bg3sim.domain.exceptions import InvalidInputError
from bg3sim.domain.types import Ability


def save_succeeds(natural_roll: int, bonus: int, dc: int) -> bool:
    """
    BG3 (bg3.wiki, Saving throw): a save succeeds when d20 + bonus meets or
    beats the DC. Natural 1s and 20s aren't special.
    """
    return natural_roll + bonus >= dc


class SaveOnSuccess(Enum):
    """What a successful save does to the damage."""

    HALF = 'half'
    NONE = 'none'


@dataclass(frozen=True, slots=True)
class SaveBonuses:
    """
    What the target adds to its d20 for each saving throw: ability modifier,
    proficiency and any other effects, as one number each. +0 by default
    (roadmap decision D17).
    """

    strength: int = 0
    dexterity: int = 0
    constitution: int = 0
    intelligence: int = 0
    wisdom: int = 0
    charisma: int = 0

    def for_ability(self, ability: Ability) -> int:
        bonus: int = getattr(self, ability.value)
        return bonus


@dataclass(frozen=True, slots=True)
class SaveProfile:
    """
    An effect the target makes a saving throw against, e.g. Fireball: a DEX
    save against the caster's DC, taking ``damage`` on a failure and half of
    it on a success.

    ``spec`` is the target's roll: its advantage or disadvantage, and Halfling
    Luck. Saves never crit, and carry no once-per-turn damage.
    """

    name: str
    dc: int
    ability: Ability
    damage: DamageProfile
    on_success: SaveOnSuccess
    spec: D20TestSpec = D20TestSpec()

    def __post_init__(self) -> None:
        if self.dc < 1:
            raise InvalidInputError('dc must be at least 1')


@dataclass(frozen=True, slots=True)
class SaveResult:
    """
    One saving throw: the target's natural d20 and bonus against the DC, and
    the damage it took.
    """

    natural_roll: int
    bonus: int
    dc: int
    damage_result: DamageResult

    def __post_init__(self) -> None:
        if not (1 <= self.natural_roll <= 20):
            raise InvalidInputError('natural_roll must be in [1, 20]')

    @property
    def succeeded(self) -> bool:
        return save_succeeds(self.natural_roll, self.bonus, self.dc)

    @property
    def total_damage(self) -> int:
        return self.damage_result.total
