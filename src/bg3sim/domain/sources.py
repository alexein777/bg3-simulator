from dataclasses import dataclass
from enum import Enum
from typing import FrozenSet, Iterable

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
    kind: SourceKind
    name: str
    description: str = ''
    tags: FrozenSet[str] = frozenset()

    def __post_init__(self) -> None:
        if not isinstance(self.tags, Iterable):
            raise InvalidInputError('tags must be an iterable of strings')

        if not isinstance(self.tags, frozenset):
            object.__setattr__(self, 'tags', frozenset(self.tags))
            object.__setattr__(self, 'tags', frozenset(self.tags))
