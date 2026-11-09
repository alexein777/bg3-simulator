from typing import Any

import pytest

from bg3sim.domain.defenses import DamageDefenses
from bg3sim.domain.exceptions import InvalidInputError
from bg3sim.domain.types import DamageType


def test_defenses_are_stored_as_frozensets_and_are_hashable() -> None:
    defenses = DamageDefenses(
        resistances=[DamageType.SLASHING, DamageType.SLASHING],
        vulnerabilities=(DamageType.FIRE,),
    )

    assert defenses.resistances == frozenset({DamageType.SLASHING})
    assert defenses.vulnerabilities == frozenset({DamageType.FIRE})
    assert defenses.immunities == frozenset()
    assert hash(defenses) == hash(
        DamageDefenses(
            resistances={DamageType.SLASHING}, vulnerabilities={DamageType.FIRE}
        )
    )


def test_defenses_are_falsy_only_when_every_type_is_taken_in_full() -> None:
    assert not DamageDefenses()
    assert DamageDefenses(resistances={DamageType.FIRE})
    assert DamageDefenses(vulnerabilities={DamageType.FIRE})
    assert DamageDefenses(immunities={DamageType.FIRE})


@pytest.mark.parametrize(
    'kwargs',
    [
        {'resistances': 'fire'},
        {'vulnerabilities': 7},
        {'immunities': ['fire']},
        {'resistances': {DamageType.UNTYPED}},
        {'immunities': {DamageType.FIRE, DamageType.UNTYPED}},
    ],
)
def test_defenses_reject_anything_but_typed_damage_types(
    kwargs: dict[str, Any],
) -> None:
    with pytest.raises(InvalidInputError):
        DamageDefenses(**kwargs)
