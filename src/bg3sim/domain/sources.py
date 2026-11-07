from collections.abc import Collection, Iterable
from dataclasses import dataclass
from enum import Enum

from bg3sim.domain.exceptions import InvalidInputError


class SourceKind(Enum):
    WEAPON = 'weapon'
    SPELL = 'spell'
    ITEM = 'item'
    FEAT = 'feat'
    ATTRIBUTE = 'attribute'
    PROFICIENCY = 'proficiency'
    CLASS_FEATURE = 'class_feature'
    CONDITION = 'condition'
    OTHER = 'other'


@dataclass(frozen=True, slots=True)
class SourceRef:
    """
    Identifies where a bonus or damage contribution comes from.
    Hashable, so it can key per-source aggregates.

    ``tags`` accepts any collection of strings and is stored as a frozenset.
    """

    kind: SourceKind
    name: str
    description: str = ''
    tags: Collection[str] = frozenset()

    def __post_init__(self) -> None:
        # A bare string is iterable, but would silently become a set of characters.
        if isinstance(self.tags, str) or not isinstance(self.tags, Iterable):
            raise InvalidInputError('tags must be a collection of strings')

        object.__setattr__(self, 'tags', frozenset(self.tags))
