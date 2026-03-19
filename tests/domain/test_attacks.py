import pytest

from bg3sim.domain.attacks import AttackBonus, AttackBonusComponent, AttackProfile
from bg3sim.domain.dice import DicePool
from bg3sim.domain.exceptions import InvalidInputError
from bg3sim.domain.sources import SourceKind, SourceRef


@pytest.fixture
def attack_bonus() -> AttackBonus:
    src = SourceRef(kind=SourceKind.OTHER, name='Test Source')
    component = AttackBonusComponent(source=src, flat=2)
    return AttackBonus(components=(component,))


def test_attack_profile_crit_min_validation(attack_bonus) -> None:
    pool = DicePool.from_label('1d6')
    with pytest.raises(InvalidInputError, match='crit_min must be in \\[1, 20\\]'):
        AttackProfile(
            name='Invalid Crit Min',
            attack_bonus=attack_bonus,
            damage=pool,
            crit_min=0,  # Invalid crit_min
        )

    with pytest.raises(InvalidInputError, match='crit_min must be in \\[1, 20\\]'):
        AttackProfile(
            name='Invalid Crit Min',
            attack_bonus=attack_bonus,
            damage=pool,
            crit_min=21,  # Invalid crit_min
        )


def test_attack_bonus_component_validation() -> None:
    with pytest.raises(
        InvalidInputError,
        match='AttackBonusComponent must have dice or non-zero flat bonus',
    ):
        src = SourceRef(kind=SourceKind.OTHER, name='Test Source')
        AttackBonusComponent(source=src)  # No flat or pool

    # Valid component with flat bonus
    src_flat = SourceRef(kind=SourceKind.OTHER, name='Flat Bonus')
    component_flat = AttackBonusComponent(source=src_flat, flat=3)
    assert component_flat.flat == 3
    assert component_flat.pool is None

    # Valid component with dice pool
    src_pool = SourceRef(kind=SourceKind.OTHER, name='Dice Bonus')
    pool = DicePool.from_label('1d4')
    component_pool = AttackBonusComponent(source=src_pool, pool=pool)
    assert component_pool.flat == 0
    assert component_pool.pool == pool


def test_attack_bonus_validation() -> None:
    with pytest.raises(
        InvalidInputError, match='AttackBonus must have at least one component'
    ):
        AttackBonus(components=())  # No components

    # Valid AttackBonus with one component
    src = SourceRef(kind=SourceKind.OTHER, name='Test Source')
    component = AttackBonusComponent(source=src, flat=2)
    bonus = AttackBonus(components=(component,))
    assert len(bonus.components) == 1
    assert bonus.components[0] == component


def test_attack_bonus_flat_constructor() -> None:
    src = SourceRef(kind=SourceKind.OTHER, name='Flat Bonus Source')
    bonus = AttackBonus.flat(value=4, source=src)
    component = bonus.components[0]

    assert len(bonus.components) == 1
    assert component.source == src
    assert component.flat == 4
    assert component.pool is None


def test_attack_bonus_pool_constructor() -> None:
    src = SourceRef(kind=SourceKind.OTHER, name='Pool Bonus Source')
    pool = DicePool.from_label('1d6')
    bonus = AttackBonus.pool(pool=pool, source=src)
    component = bonus.components[0]

    assert len(bonus.components) == 1
    assert component.source == src
    assert component.flat == 0
    assert component.pool == pool
