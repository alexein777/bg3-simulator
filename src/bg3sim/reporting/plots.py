from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Optional, Sequence

import matplotlib.pyplot as plt

from bg3sim.domain.sources import SourceRef
from bg3sim.reporting.math import ecdf, running_mean

PlotFunc = Callable[[plt.Axes, object], None]


@dataclass(frozen=True, slots=True)
class PlotFigure:
    """
    Lightweight wrapper around a single matplotlib Figure + Axes.

    Design goals:
      - composable: multiple calls add multiple lines/bars/hists onto the SAME axes
      - explicit axes: plot functions get an `ax` parameter (no implicit global pyplot state)
      - easy saving/closing to avoid memory leaks in batch runs
    """

    name: str
    size: tuple[float, float] = (6.0, 4.0)
    title: str = ''

    _fig: plt.Figure = None
    _ax: plt.Axes = None

    def __post_init__(self) -> None:
        fig, ax = plt.subplots(figsize=self.size)
        if self.title:
            fig.suptitle(self.title)

        object.__setattr__(self, '_fig', fig)
        object.__setattr__(self, '_ax', ax)

    @property
    def fig(self) -> plt.Figure:
        return self._fig

    @property
    def ax(self) -> plt.Axes:
        return self._ax

    def plot(
        self, func: Callable[[plt.Axes, ...], None], *args, **kwargs
    ) -> 'PlotFigure':
        """
        Call a plot function with this figure's axes.

        Convention: `func(ax, *args, **kwargs)`.
        """
        func(self._ax, *args, **kwargs)
        return self

    def finalize(
        self, *, legend: bool = True, tight_layout: bool = True
    ) -> 'PlotFigure':
        if legend:
            handles, labels = self._ax.get_legend_handles_labels()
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


def plot_(
    ax: plt.Axes,
    ys: Sequence[float | int],
    xs: Sequence[float | int],
    *,
    label: Optional[str] = None,
    color: Optional[str] = None,
    xlabel: Optional[str] = None,
    ylabel: Optional[str] = None,
) -> None:
    ax.plot(xs, ys, label=label, color=color)
    if xlabel:
        ax.set_xlabel(xlabel)
    if ylabel:
        ax.set_ylabel(ylabel)


def plot_metric_vs_ac(
    ax: plt.Axes,
    ac_values: Sequence[int],
    metric_values: Sequence[float],
    *,
    label: Optional[str] = None,
    color: Optional[str] = None,
    metric_name: str = 'Metric',
    marker: Optional[str] = None,
) -> None:
    """Plot a metric series against Armor Class values.

    This is a reusable primitive for sweeps such as mean damage vs AC,
    hit rate vs AC, and crit rate vs AC.
    """

    if len(ac_values) != len(metric_values):
        raise ValueError('ac_values and metric_values must have same length')

    if not ac_values:
        return

    ax.plot(ac_values, metric_values, label=label, color=color, marker=marker)
    ax.set_xlabel('Armor Class (AC)')
    ax.set_ylabel(metric_name)


def plot_damage_per_turn(
    ax: plt.Axes,
    damage_per_turn: Sequence[int],
    *,
    label: Optional[str] = None,
    color: Optional[str] = None,
) -> None:
    x = range(1, len(damage_per_turn) + 1)
    ax.plot(x, damage_per_turn, label=label, color=color)
    ax.set_xlabel('Turn')
    ax.set_ylabel('Damage')


def plot_running_average(
    ax: plt.Axes,
    damage_per_turn: Sequence[int],
    *,
    label: Optional[str] = None,
    color: Optional[str] = None,
) -> None:
    avg = running_mean(damage_per_turn)
    x = range(1, len(avg) + 1)
    ax.plot(x, avg, label=label, color=color)
    ax.set_xlabel('Turn')
    ax.set_ylabel('Avg damage')


def plot_damage_histogram(
    ax: plt.Axes,
    damage_per_turn: Sequence[int],
    *,
    bins: int = 30,
    label: Optional[str] = None,
    color: Optional[str] = None,
) -> None:
    ax.hist(damage_per_turn, bins=bins, label=label, color=color)
    ax.set_xlabel('Damage')
    ax.set_ylabel('Frequency')


def plot_damage_ecdf(
    ax: plt.Axes,
    damage_per_turn: Sequence[int],
    *,
    label: Optional[str] = None,
    color: Optional[str] = None,
    show_grid: bool = True,
) -> None:
    """
    Plot ECDF of damage per turn.

    Interpretation:
      - For any damage threshold d on x-axis, y gives P(Damage <= d).
      - So P(Damage >= d) = 1 - ECDF(d - epsilon).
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
    ax: plt.Axes,
    values: dict[SourceRef, int],
    *,
    top_n: int = 15,
    rotate_labels: bool = True,
) -> None:
    items = sorted(values.items(), key=lambda kv: kv[1], reverse=True)[:top_n]
    labels = [src.name for src, _ in items]
    heights = [v for _, v in items]

    ax.bar(range(len(heights)), heights)
    ax.set_ylabel('Damage')
    ax.set_xlabel('Source')

    ax.set_xticks(range(len(labels)))
    ax.set_xticklabels(labels, rotation=45 if rotate_labels else 0, ha='right')


def plot_bar_by_damage_type(
    ax: plt.Axes,
    values: dict[str, int],
    *,
    top_n: int = 15,
    rotate_labels: bool = True,
) -> None:
    items = sorted(values.items(), key=lambda kv: kv[1], reverse=True)[:top_n]
    labels = [k for k, _ in items]
    heights = [v for _, v in items]

    ax.bar(range(len(heights)), heights)
    ax.set_ylabel('Damage')
    ax.set_xlabel('Damage type')

    ax.set_xticks(range(len(labels)))
    ax.set_xticklabels(labels, rotation=45 if rotate_labels else 0, ha='right')


def add_vertical_line(
    ax: plt.Axes,
    x: float,
    *,
    label: Optional[str] = None,
    linestyle: str = '--',
) -> None:
    ax.axvline(x=x, linestyle=linestyle, label=label)
