from collections.abc import Collection, Iterable
from dataclasses import dataclass

from bg3sim.domain.exceptions import InvalidInputError
from bg3sim.domain.types import DamageType


@dataclass(frozen=True, slots=True)
class DamageDefenses:
    """
    The damage types a target resists, is vulnerable to, or is immune to.

    A type may be in more than one set, as when separate effects grant them;
    ``engine/defenses.py`` resolves that with BG3's rules. Each collection is
    stored as a frozenset. Untyped damage can't be defended against: it isn't a
    BG3 damage type.
    """

    resistances: Collection[DamageType] = frozenset()
    vulnerabilities: Collection[DamageType] = frozenset()
    immunities: Collection[DamageType] = frozenset()

    def __post_init__(self) -> None:
        for name in ('resistances', 'vulnerabilities', 'immunities'):
            object.__setattr__(self, name, _damage_types(name, getattr(self, name)))

    def __bool__(self) -> bool:
        """False when the target takes every damage type in full."""
        return bool(self.resistances or self.vulnerabilities or self.immunities)


def _damage_types(name: str, value: object) -> frozenset[DamageType]:
    # A bare string is iterable, but would silently become a set of characters.
    if isinstance(value, str) or not isinstance(value, Iterable):
        raise InvalidInputError(f'{name} must be a collection of damage types')

    types = frozenset(value)
    if not all(isinstance(t, DamageType) for t in types):
        raise InvalidInputError(f'{name} must contain only damage types')

    if DamageType.UNTYPED in types:
        raise InvalidInputError(f'{name} cannot include untyped damage')

    return types
