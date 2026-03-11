from bg3sim.reporting.math import ecdf, running_mean


def test_running_mean_empty_for_no_values() -> None:
    assert running_mean([]) == []


def test_running_mean_basic() -> None:
    values = [1, 2, 3, 4]
    expected = [1.0, 1.5, 2.0, 2.5]
    assert running_mean(values) == expected


def test_ecdf_basic() -> None:
    x, y = ecdf([3, 1, 2, 2])
    assert x == [1, 2, 2, 3]
    assert y == [0.25, 0.5, 0.75, 1.0]


def test_running_mean_single_value() -> None:
    assert running_mean([42]) == [42.0]


def test_running_mean_with_negative_values() -> None:
    values = [3, -1, -2, 4]
    expected = [3.0, 1.0, 0.0, 1.0]
    assert running_mean(values) == expected


def test_ecdf_empty_returns_two_empty_lists() -> None:
    x, y = ecdf([])
    assert x == []
    assert y == []


def test_ecdf_single_value() -> None:
    x, y = ecdf([7])
    assert x == [7]
    assert y == [1.0]


def test_ecdf_sorts_negative_and_duplicate_values() -> None:
    x, y = ecdf([-1, 2, -1, 0])
    assert x == [-1, -1, 0, 2]
    assert y == [0.25, 0.5, 0.75, 1.0]


def test_ecdf_invariants() -> None:
    values = [5, 1, 9, 1, 2]
    x, y = ecdf(values)

    assert len(x) == len(values)
    assert len(y) == len(values)
    assert y[-1] == 1.0
    assert all(curr >= prev for prev, curr in zip(y, y[1:]))
