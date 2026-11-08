import random

from bg3sim.engine.rng import RNG


def test_rng_deterministic() -> None:
    seed = 12345
    rng1 = RNG(seed=seed)
    rng2 = RNG(seed=seed)

    values1 = [rng1.randint(1, 100) for _ in range(100)]
    values2 = [rng2.randint(1, 100) for _ in range(100)]

    assert values1 == values2


def test_rng_different_seeds() -> None:
    rng1 = RNG(seed=12345)
    rng2 = RNG(seed=54321)

    values1 = [rng1.randint(1, 100) for _ in range(100)]
    values2 = [rng2.randint(1, 100) for _ in range(100)]

    assert values1 != values2


def test_rng_range() -> None:
    rng = RNG(seed=42)
    for _ in range(100):
        value = rng.randint(1, 10)
        assert 1 <= value <= 10


def test_rng_draws_exactly_what_random_randint_draws() -> None:
    # RNG.randint calls randrange(a, b + 1) directly; seeded results rely on
    # it matching random.Random.randint draw for draw.
    rng, reference = RNG(seed=2026), random.Random(2026)
    ranges = [(1, 20), (1, 4), (1, 6), (1, 12), (1, 2), (3, 3)] * 50

    assert [rng.randint(a, b) for a, b in ranges] == [
        reference.randint(a, b) for a, b in ranges
    ]
