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


