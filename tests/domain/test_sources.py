import pytest

from bg3sim.domain.exceptions import InvalidInputError
from bg3sim.domain.sources import SourceKind, SourceRef


def test_source_ref_normalizes_tags_to_frozenset() -> None:
    ref = SourceRef(kind=SourceKind.WEAPON, name='Dagger +1', tags=['offhand', 'light'])

    assert ref.tags == frozenset({'offhand', 'light'})
    assert isinstance(ref.tags, frozenset)


def test_source_refs_with_equal_fields_are_equal_and_hashable() -> None:
    a = SourceRef(kind=SourceKind.FEAT, name='Savage Attacker', tags=('feat',))
    b = SourceRef(kind=SourceKind.FEAT, name='Savage Attacker', tags=['feat'])

    assert a == b
    assert {a: 1}[b] == 1


@pytest.mark.parametrize('tags', ['mainhand', 42])
def test_source_ref_rejects_tags_that_are_not_a_collection_of_strings(
    tags: object,
) -> None:
    with pytest.raises(InvalidInputError, match='tags must be a collection of strings'):
        SourceRef(kind=SourceKind.ITEM, name='Ring', tags=tags)  # type: ignore[arg-type]
