from pathlib import Path

import matplotlib
import pytest

matplotlib.use('Agg')  # headless backend for CI

from bg3sim.domain.sources import SourceKind, SourceRef
from bg3sim.reporting.exceptions import ReportingValidationError
from bg3sim.reporting.plots import (
    PlotFigure,
    plot_bar_by_damage_type,
    plot_bar_by_source,
    plot_damage_histogram,
    plot_damage_per_turn,
    plot_metric_vs_ac,
    plot_running_average,
)


def test_plot_damage_per_turn_adds_one_line_and_labels() -> None:
    dpt = [1, 2, 3, 4, 5]

    fig = PlotFigure(name='t', title='T')
    fig.plot(plot_damage_per_turn, dpt, label='buildA')

    ax = fig.ax
    assert len(ax.lines) == 1
    assert ax.get_xlabel() == 'Turn'
    assert ax.get_ylabel() == 'Damage'


def test_plot_running_average_adds_one_line() -> None:
    dpt = [10, 0, 10, 0, 10]

    fig = PlotFigure(name='t')
    fig.plot(plot_running_average, dpt, label='avg')

    assert len(fig.ax.lines) == 1


def test_plot_histogram_adds_patches() -> None:
    dpt = [1, 1, 2, 3, 3, 3, 4]

    fig = PlotFigure(name='t')
    fig.plot(plot_damage_histogram, dpt, bins=4)

    # histogram adds rectangle patches
    assert len(fig.ax.patches) > 0
    assert fig.ax.get_xlabel() == 'Damage'
    assert fig.ax.get_ylabel() == 'Frequency'


def test_finalize_adds_legend_when_labels_exist() -> None:
    dpt = [1, 2, 3]

    fig = PlotFigure(name='t')
    fig.plot(plot_damage_per_turn, dpt, label='A')
    fig.finalize(legend=True)

    assert fig.ax.get_legend() is not None


def test_plot_bar_by_damage_type_adds_bars() -> None:
    values = {'slashing': 10, 'radiant': 7}

    fig = PlotFigure(name='t')
    fig.plot(plot_bar_by_damage_type, values, top_n=10)

    assert len(fig.ax.patches) == 2  # two bars


def test_plot_bar_by_source_adds_bars() -> None:
    s1 = SourceRef(kind=SourceKind.WEAPON, name='Longsword')
    s2 = SourceRef(kind=SourceKind.CLASS_FEATURE, name='Divine Smite')

    values = {s1: 12, s2: 8}

    fig = PlotFigure(name='t')
    fig.plot(plot_bar_by_source, values, top_n=10)

    assert len(fig.ax.patches) == 2  # two bars


def test_save_writes_png(tmp_path) -> None:
    dpt = [1, 2, 3]

    fig = PlotFigure(name='t')
    fig.plot(plot_damage_per_turn, dpt, label='A').finalize()

    out = tmp_path / 'plot.png'
    fig.save(out)

    assert out.exists()
    assert out.stat().st_size > 0


def test_plot_metric_vs_ac_adds_line_and_labels() -> None:
    ac = [12, 13, 14, 15]
    mean_damage = [22.0, 19.0, 15.5, 12.0]

    fig = PlotFigure(name='metric-vs-ac')
    fig.plot(plot_metric_vs_ac, ac, mean_damage, metric_name='Mean damage', label='A')

    assert len(fig.ax.lines) == 1
    assert fig.ax.get_xlabel() == 'Armor Class (AC)'
    assert fig.ax.get_ylabel() == 'Mean damage'


def test_plot_metric_vs_ac_supports_multiple_series_on_same_axes() -> None:
    ac = [12, 14, 16]
    hit_rate = [0.92, 0.82, 0.7]
    crit_rate = [0.18, 0.15, 0.12]

    fig = PlotFigure(name='rates-vs-ac')
    fig.plot(plot_metric_vs_ac, ac, hit_rate, metric_name='Rate', label='Hit rate')
    fig.plot(plot_metric_vs_ac, ac, crit_rate, metric_name='Rate', label='Crit rate')
    fig.finalize(legend=True)

    assert len(fig.ax.lines) == 2
    assert fig.ax.get_legend() is not None


def test_plot_metric_vs_ac_raises_for_mismatched_lengths() -> None:
    fig = PlotFigure(name='bad-input')

    with pytest.raises(ReportingValidationError, match='same length'):
        fig.plot(plot_metric_vs_ac, [12, 13], [0.5], metric_name='Hit rate')
