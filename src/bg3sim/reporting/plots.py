from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
from pathlib import Path

import matplotlib.pyplot as plt
from matplotlib.axes import Axes
from matplotlib.figure import Figure

from bg3sim.domain.sources import SourceRef
from bg3sim.domain.types import DamageType
from bg3sim.reporting.exceptions import ReportingValidationError
from bg3sim.reporting.math import ecdf, running_mean


@dataclass(frozen=True, slots=True)
class PlotFigure:
    """
    Lightweight wrapper around a single matplotlib Figure + Axes.

    Design goals:
      - composable: multiple calls add multiple lines/bars/hists onto the SAME axes
      - explicit axes: plot functions get an `ax` parameter (no implicit pyplot state)
      - easy saving/closing to avoid memory leaks in batch runs
    """

    name: str
    size: tuple[float, float] = (6.0, 4.0)
    title: str = ''

    _fig: Figure = field(init=False, repr=False, compare=False)
    _ax: Axes = field(init=False, repr=False, compare=False)

    def __post_init__(self) -> None:
        fig, ax = plt.subplots(figsize=self.size)
        if self.title:
            fig.suptitle(self.title)

        object.__setattr__(self, '_fig', fig)
        object.__setattr__(self, '_ax', ax)

    @property
    def fig(self) -> Figure:
        return self._fig

    @property
    def ax(self) -> Axes:
        return self._ax

    def plot(
        self, func: Callable[..., None], *args: object, **kwargs: object
    ) -> 'PlotFigure':
        """Call ``func(ax, *args, **kwargs)`` with this figure's axes."""
        func(self._ax, *args, **kwargs)
        return self

    def finalize(
        self, *, legend: bool = True, tight_layout: bool = True
    ) -> 'PlotFigure':
        if legend:
            _, labels = self._ax.get_legend_handles_labels()
            if labels:
                self._ax.legend()
        if tight_layout:
            self._fig.tight_layout()
        return self

    def save(self, path: Path, *, dpi: int = 150, close: bool = True) -> Path:
        path.parent.mkdir(parents=True, exist_ok=True)
        self._fig.savefig(path, dpi=dpi)
        if close:
            plt.close(self._fig)
        return path


# -----------------------------
# Plot primitives (ax-based)
# -----------------------------


def plot_metric_vs_ac(
    ax: Axes,
    ac_values: Sequence[int],
    metric_values: Sequence[float],
    *,
    label: str | None = None,
    color: str | None = None,
    metric_name: str = 'Metric',
    marker: str | None = None,
) -> None:
    """Plot a metric series (mean damage, hit rate, ...) against Armor Class."""
    if len(ac_values) != len(metric_values):
        raise ReportingValidationError(
            'ac_values and metric_values must have same length'
        )

    if not ac_values:
        return

    ax.plot(ac_values, metric_values, label=label, color=color, marker=marker)
    ax.set_xlabel('Armor Class (AC)')
    ax.set_ylabel(metric_name)


def plot_damage_per_turn(
    ax: Axes,
    damage_per_turn: Sequence[int],
    *,
    label: str | None = None,
    color: str | None = None,
) -> None:
    x = range(1, len(damage_per_turn) + 1)
    ax.plot(x, damage_per_turn, label=label, color=color)
    ax.set_xlabel('Turn')
    ax.set_ylabel('Damage')


def plot_running_average(
    ax: Axes,
    damage_per_turn: Sequence[int],
    *,
    label: str | None = None,
    color: str | None = None,
) -> None:
    avg = running_mean(damage_per_turn)
    x = range(1, len(avg) + 1)
    ax.plot(x, avg, label=label, color=color)
    ax.set_xlabel('Turn')
    ax.set_ylabel('Avg damage')


def plot_damage_histogram(
    ax: Axes,
    damage_per_turn: Sequence[int],
    *,
    bins: int = 30,
    label: str | None = None,
    color: str | None = None,
) -> None:
    ax.hist(damage_per_turn, bins=bins, label=label, color=color)
    ax.set_xlabel('Damage')
    ax.set_ylabel('Frequency')


def plot_damage_ecdf(
    ax: Axes,
    damage_per_turn: Sequence[int],
    *,
    label: str | None = None,
    color: str | None = None,
    show_grid: bool = True,
) -> None:
    """
    Plot the ECDF of damage per turn: for a threshold d on the x-axis, y gives
    P(Damage <= d), so P(Damage >= d) = 1 - ECDF(d - epsilon).
    """
    x, y = ecdf(damage_per_turn)
    if not x:
        return

    ax.step(x, y, where='post', label=label, color=color)
    ax.set_xlabel('Damage per turn')
    ax.set_ylabel('P(Damage ≤ x)')
    ax.set_ylim(0.0, 1.0)

    if show_grid:
        ax.grid(True, which='both', axis='both')


def plot_bar_by_source(
    ax: Axes,
    values: Mapping[SourceRef, int],
    *,
    top_n: int = 15,
    rotate_labels: bool = True,
) -> None:
    _plot_top_bars(
        ax,
        [(src.name, amount) for src, amount in values.items()],
        top_n=top_n,
        rotate_labels=rotate_labels,
        xlabel='Source',
    )


def plot_bar_by_damage_type(
    ax: Axes,
    values: Mapping[DamageType, int],
    *,
    top_n: int = 15,
    rotate_labels: bool = True,
) -> None:
    _plot_top_bars(
        ax,
        [(damage_type.value, amount) for damage_type, amount in values.items()],
        top_n=top_n,
        rotate_labels=rotate_labels,
        xlabel='Damage type',
    )


def _plot_top_bars(
    ax: Axes,
    labeled_amounts: Sequence[tuple[str, int]],
    *,
    top_n: int,
    rotate_labels: bool,
    xlabel: str,
) -> None:
    # Pairs, not a dict: distinct sources may share a display name.
    items = sorted(labeled_amounts, key=lambda kv: kv[1], reverse=True)[:top_n]
    labels = [label for label, _ in items]
    heights = [amount for _, amount in items]

    ax.bar(range(len(heights)), heights)
    ax.set_ylabel('Damage')
    ax.set_xlabel(xlabel)

    ax.set_xticks(range(len(labels)))
    ax.set_xticklabels(labels, rotation=45 if rotate_labels else 0, ha='right')


def add_vertical_line(
    ax: Axes,
    x: float,
    *,
    label: str | None = None,
    linestyle: str = '--',
) -> None:
    ax.axvline(x=x, linestyle=linestyle, label=label)
