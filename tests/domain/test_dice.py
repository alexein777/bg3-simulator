import dataclasses

import pytest

from bg3sim.domain.dice import DicePool, Die, PoolRoll
from bg3sim.domain.exceptions import InvalidInputError
from bg3sim.engine.rng import RNG


def test_die_valid_sides() -> None:
    for sides in Die.ALLOWED_SIDES:
        die = Die(sides)
        assert die.sides == sides
        assert die.label == f'd{sides}'


def test_die_invalid_sides() -> None:
    invalid_sides = [1, 3, 5, 7, 9, 11, 13, 15, 16, 18, 19, 21]
    for sides in invalid_sides:
        with pytest.raises(InvalidInputError, match=f'Unsupported die: d{sides}'):
            Die(sides)


def test_die_immutable() -> None:
    die = Die(6)
    with pytest.raises(dataclasses.FrozenInstanceError):
        die.sides = 8  # type: ignore[misc]


def test_die_roll_range() -> None:
    rng = RNG(seed=42)
    die = Die(6)
    for _ in range(100):
        result = die.roll(rng)
        assert 1 <= result <= 6


def test_known_roll_value() -> None:
    rng = RNG(seed=0)
    die = Die(6)
    assert die.roll(rng) == 4


def test_die_roll_deterministic() -> None:
    seed = 123
    rng1 = RNG(seed=seed)
    rng2 = RNG(seed=seed)

    die = Die(20)
    n_rolls = 100
    rolls1 = [die.roll(rng1) for _ in range(n_rolls)]
    rolls2 = [die.roll(rng2) for _ in range(n_rolls)]

    assert rolls1 == rolls2


def test_die_roll_different_seeds() -> None:
    rng1 = RNG(seed=123)
    rng2 = RNG(seed=456)

    die = Die(10)
    n_rolls = 100
    rolls1 = [die.roll(rng1) for _ in range(n_rolls)]
    rolls2 = [die.roll(rng2) for _ in range(n_rolls)]

    assert rolls1 != rolls2


def test_dice_pool_invalid_non_positive_count() -> None:
    die = Die(6)
    with pytest.raises(InvalidInputError, match='Count must be at least 1'):
        DicePool(die, -1)

    with pytest.raises(InvalidInputError, match='Count must be at least 1'):
        DicePool(die, 0)


def test_dice_pool_invalid_excessive_count() -> None:
    die = Die(6)
    assert DicePool(die, DicePool.MAX_COUNT).count == 1000
    with pytest.raises(
        InvalidInputError, match='Count must be at most 1000 dice to prevent abuse'
    ):
        DicePool(die, DicePool.MAX_COUNT + 1)


def test_dice_pool_roll_length() -> None:
    rng = RNG(seed=42)
    die = Die(6)
    pool = DicePool(die, 3)
    roll = pool.roll(rng)
    assert len(roll.rolls) == 3


def test_dice_pool_roll_range() -> None:
    rng = RNG(seed=42)
    die = Die(6)
    pool = DicePool(die, 5)
    roll = pool.roll(rng)
    for result in roll.rolls:
        assert 1 <= result <= 6


def test_dice_pool_total_range() -> None:
    rng = RNG(seed=42)
    die = Die(6)
    pool = DicePool(die, 4)
    roll = pool.roll(rng)
    assert 4 <= roll.total <= 24


def test_dice_pool_expected_value() -> None:
    pool1 = DicePool(Die(6), 3)
    expected1 = 3 * (6 + 1) / 2
    assert pool1.expected_value == expected1

    pool2 = DicePool(Die(8), 2)
    expected2 = 2 * (8 + 1) / 2
    assert pool2.expected_value == expected2


def test_dice_pool_from_label_valid() -> None:
    labels = ['3d6', '3D6', ' 3d6 ', '  3D6  ']
    for label in labels:
        pool = DicePool.from_label(label)
        assert pool.die.sides == 6
        assert pool.count == 3
        assert pool.label == '3d6'


def test_dice_pool_from_label_invalid() -> None:
    with pytest.raises(InvalidInputError, match='Invalid dice pool label: 2d'):
        DicePool.from_label('2d')

    with pytest.raises(InvalidInputError, match='Invalid dice pool label: d6'):
        DicePool.from_label('d6')

    with pytest.raises(InvalidInputError, match='Invalid dice pool label: 3x6'):
        DicePool.from_label('3x6')

    with pytest.raises(InvalidInputError, match='Unsupported die: d7'):
        DicePool.from_label('2d7')


def test_dice_pool_roll_deterministic() -> None:
    seed = 123
    rng1 = RNG(seed=seed)
    rng2 = RNG(seed=seed)

    die = Die(8)
    pool = DicePool(die, 4)
    roll1 = pool.roll(rng1)
    roll2 = pool.roll(rng2)

    assert roll1.rolls == roll2.rolls


def test_dice_pool_total_deterministic() -> None:
    seed = 123
    rng1 = RNG(seed=seed)
    rng2 = RNG(seed=seed)

    die = Die(8)
    pool = DicePool(die, 4)
    roll1 = pool.roll(rng1)
    roll2 = pool.roll(rng2)

    assert roll1.total == roll2.total


def test_dice_pool_roll_different_seeds() -> None:
    rng1 = RNG(seed=123)
    rng2 = RNG(seed=456)

    die = Die(8)
    pool = DicePool(die, 10)
    roll1 = pool.roll(rng1)
    roll2 = pool.roll(rng2)

    assert roll1.rolls != roll2.rolls


def test_dice_pool_roll_known_total() -> None:
    rng = RNG(seed=0)
    die = Die(6)
    pool = DicePool(die, 3)
    roll = pool.roll(rng)
    assert roll.total == 9


def test_dice_pool_roll_with_total_consistency() -> None:
    rng = RNG(seed=7)
    pool = DicePool(die=Die(6), count=4)

    roll = pool.roll(rng)
    assert roll.total == sum(roll.rolls)


def test_d6_mean_approx() -> None:
    rng = RNG(seed=0)
    pool = DicePool(die=Die(6), count=1)

    n = 50_000
    avg = sum(pool.roll(rng).total for _ in range(n)) / n

    # mean of d6 is 3.5; allow small tolerance
    assert abs(avg - 3.5) < 0.05


def test_pool_roll_invalid_number_of_rolls() -> None:
    pool = DicePool(die=Die(6), count=2)

    with pytest.raises(InvalidInputError):
        PoolRoll(pool=pool, rolls=[1])

    with pytest.raises(InvalidInputError):
        PoolRoll(pool=pool, rolls=[1, 2, 3])


def test_pool_roll_input_is_normalized_and_immutable() -> None:
    pool = DicePool(die=Die(6), count=3)
    source = [2, 3, 4]
    pr = PoolRoll(pool=pool, rolls=source)

    # internal representation should be a tuple and not alias the original list
    assert isinstance(pr.rolls, tuple)
    assert pr.rolls == (2, 3, 4)
    source[0] = 6
    assert pr.rolls == (2, 3, 4)

    # should be frozen dataclass: attempts to assign must raise
    with pytest.raises(dataclasses.FrozenInstanceError):
        pr.rolls = (1, 1, 1)  # type: ignore[misc]


def test_pool_roll_rolls_out_of_bounds() -> None:
    pool = DicePool(die=Die(6), count=2)

    with pytest.raises(InvalidInputError):
        PoolRoll(pool=pool, rolls=[0, 3])

    with pytest.raises(InvalidInputError):
        PoolRoll(pool=pool, rolls=[1, 7])
