import dataclasses

import pytest

from bg3sim.domain.dice import Die
from bg3sim.engine.rng import RNG


def test_die_valid_sides() -> None:
    for sides in Die.ALLOWED_SIDES:
        die = Die(sides)
        assert die.sides == sides
        assert die.label == f'd{sides}'


def test_die_invalid_sides() -> None:
    invalid_sides = [1, 3, 5, 7, 9, 11, 13, 15, 16, 18, 19, 21]
    for sides in invalid_sides:
        with pytest.raises(ValueError, match=f'Unsupported die: d{sides}'):
            Die(sides)


def tet_die_immutable() -> None:
    die = Die(6)
    with pytest.raises(dataclasses.FrozenInstanceError):
        die.sides = 8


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

