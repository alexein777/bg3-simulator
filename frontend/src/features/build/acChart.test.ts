import { describe, expect, test } from 'vitest';

import type { AcSweepRow, TurnMetrics, TurnSimulationRequest } from '../../api/types';
import {
    areaPath,
    CHART_STAT_LIST,
    CHART_STATS,
    chartAcs,
    chartGeometry,
    chartPoints,
    chartTurnsPerAc,
    formatChange,
    formatStat,
    linePath,
    nearestPoint,
    niceStep,
    plotPoints,
    SAVE_STAT_LIST,
    pointAt,
    sweepRequestFor,
    tickLabel,
    type PlotPoint,
} from './acChart';
import fixture from './fixtures/thief-rogue-4.request.json';

function metrics(mean: number, hitRate = 0.5): TurnMetrics {
    return {
        mean_damage: mean,
        stddev_damage: 1,
        median_damage: mean,
        p90_damage: mean,
        p95_damage: mean,
        max_damage: Math.ceil(mean),
        total_damage: mean * 100,
        zero_damage_rate: 0.1,
        hit_rate: hitRate,
        crit_rate: 0.05,
        miss_rate: 1 - hitRate,
        nat1_rate: 0.05,
        failed_save_rate: null,
        mean_damage_per_save: null,
    };
}

function plot(ac: number, value: number): PlotPoint {
    return { ac, value };
}

describe('chartAcs', () => {
    test('charts even ACs from 10 to 36, plus an odd target', () => {
        expect(chartAcs(16)).toEqual([10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36]);
        expect(chartAcs(17)).toContain(17);
        expect(chartAcs(17)).toHaveLength(15);
        expect(chartAcs(36)).toHaveLength(14);
    });

    test('starts lower when the target is below 10', () => {
        expect(chartAcs(5).slice(0, 2)).toEqual([5, 10]);
    });
});

test("chartTurnsPerAc uses the run's turns, up to 10,000", () => {
    expect(chartTurnsPerAc(1_000)).toBe(1_000);
    expect(chartTurnsPerAc(10_000)).toBe(10_000);
    expect(chartTurnsPerAc(100_000)).toBe(10_000);
});

test('sweepRequestFor sends the run plan for every charted AC but the target', () => {
    const run = fixture as TurnSimulationRequest;
    const sweep = sweepRequestFor(run);

    expect(sweep).toEqual({
        iterations: 10_000,
        seed: 42,
        ac_values: [10, 12, 14, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36],
        plan: run.plan,
        budget_spec: run.budget_spec,
        target_defenses: run.target_defenses,
        target_saves: run.target_saves,
    });
});

test("sweepRequestFor keeps the target's defenses and save bonuses at every AC", () => {
    const target_defenses = { resistances: ['piercing' as const], vulnerabilities: [], immunities: ['fire' as const] };
    const target_saves = { ...fixture.target_saves, dexterity: 5, charisma: -2 };

    const sweep = sweepRequestFor({ ...(fixture as TurnSimulationRequest), target_defenses, target_saves });

    expect(sweep.target_defenses).toEqual(target_defenses);
    expect(sweep.target_saves).toEqual(target_saves);
});

describe('chartPoints', () => {
    const rows: AcSweepRow[] = [
        { ac: 18, sample_size: 500, metrics: metrics(8, 0.4) },
        { ac: 12, sample_size: 500, metrics: metrics(14, 0.7) },
    ];

    test('adds the run itself as the target point and sorts by AC', () => {
        const points = chartPoints(rows, { ac: 15, sampleSize: 10_000, metrics: metrics(11.25, 0.55) });

        expect(points.map((p) => p.ac)).toEqual([12, 15, 18]);
        expect(points[1]).toEqual({ ac: 15, sampleSize: 10_000, metrics: metrics(11.25, 0.55) });
    });

    test('prefers the run over a sweep row at the same AC', () => {
        const points = chartPoints(rows, { ac: 18, sampleSize: 10_000, metrics: metrics(7.5) });

        expect(points.map((p) => p.ac)).toEqual([12, 18]);
        expect(pointAt(points, 18)?.metrics.mean_damage).toBe(7.5);
    });
});

test('nearestPoint picks the closest AC and the lower one on a tie', () => {
    const points = [plot(10, 5), plot(12, 4), plot(14, 3)];

    expect(nearestPoint(points, 12.9).ac).toBe(12);
    expect(nearestPoint(points, 13).ac).toBe(12);
    expect(nearestPoint(points, 99).ac).toBe(14);
    expect(() => nearestPoint([], 10)).toThrow('nearestPoint needs at least one point');
});

test.each([
    [19.3, 5],
    [21, 5],
    [30, 10],
    [9, 2],
    [2.1, 0.5],
    [0, 1],
])('niceStep(%s) is %s', (max, step) => {
    expect(niceStep(max)).toBe(step);
});

describe('chartGeometry', () => {
    const points = [plot(10, 19.3), plot(20, 9.6), plot(36, 1.2)];
    const geometry = chartGeometry([points], { width: 330, height: 150 });

    test('rounds the damage axis up to a nice maximum', () => {
        expect(geometry.yMax).toBe(20);
        expect(geometry.yTicks).toEqual([0, 5, 10, 15, 20]);
        expect(geometry.xTicks).toEqual([10, 15, 20, 25, 30, 35]);
    });

    test('maps AC left to right and damage bottom to top, inside the margins', () => {
        expect(geometry.x(10)).toBe(geometry.left);
        expect(geometry.x(36)).toBe(geometry.right);
        expect(geometry.y(0)).toBe(geometry.bottom);
        expect(geometry.y(20)).toBe(geometry.top);
        expect(geometry.acAt(geometry.x(23))).toBeCloseTo(23);
    });

    test('fits every series, so a previous run is never clipped', () => {
        const previous = [plot(8, 31), plot(36, 2)];
        const both = chartGeometry([points, previous], { width: 330, height: 150 });

        expect(both.minAc).toBe(8);
        expect(both.yMax).toBe(40);
    });

    test('needs a point', () => {
        expect(() => chartGeometry([[], []], { width: 330, height: 150 })).toThrow(
            'chartGeometry needs at least one point',
        );
    });
});

test('linePath and areaPath trace the points, closing the area at zero damage', () => {
    const points = [plot(10, 10), plot(20, 5)];
    const geometry = chartGeometry([points], { width: 140, height: 130 });
    // Plot area: x 30..130, y 10..110; yMax 10.

    expect(linePath(points, geometry)).toBe('M30,10 L130,60');
    expect(areaPath(points, geometry)).toBe('M30,10 L130,60 L130,110 L30,110 Z');
});

describe('chart statistics', () => {
    const m = {
        ...metrics(16.214, 0.6031),
        median_damage: 15,
        p90_damage: 25.4,
        p95_damage: 28,
        max_damage: 44,
    };

    test('each statistic, in tab order, reads its metric and formats it', () => {
        const shown = CHART_STAT_LIST.map((stat) => [
            stat.tab,
            stat.title,
            formatStat(stat, stat.value(m)),
            stat.readout,
        ]);

        expect(shown).toEqual([
            ['DPT', 'Damage vs AC', '16.21', 'damage per turn'],
            ['Median', 'Median damage vs AC', '15', 'median damage'],
            ['p90', 'p90 damage vs AC', '25.4', 'p90 damage'],
            ['p95', 'p95 damage vs AC', '28', 'p95 damage'],
            ['Max', 'Max damage vs AC', '44', 'max damage'],
            ['Hit %', 'Hit chance vs AC', '60.3%', 'hit chance'],
            ['Crit %', 'Crit chance vs AC', '5.0%', 'crit chance'],
            ['Whiffed %', 'Whiffed turns vs AC', '10.0%', 'whiffed turns'],
        ]);
        expect(CHART_STATS.p95).toBe(CHART_STAT_LIST[3]);
    });

    test.each([
        ['mean', 2.314, '+2.31'],
        ['mean', -0.5, '−0.50'],
        ['mean', 0.001, '±0.00'],
        ['median', -3, '−3.0'],
        ['hit', 0.0442, '+4.4 pts'],
        ['hit', -0.0004, '±0.0 pts'],
    ] as const)('formatChange(%s, %s) is %s', (id, change, text) => {
        expect(formatChange(CHART_STATS[id], change)).toBe(text);
    });

    test('percent axes label ticks as percentages', () => {
        expect(tickLabel(CHART_STATS.hit, 0.4)).toBe('40%');
        expect(tickLabel(CHART_STATS.mean, 2.5)).toBe('2.5');
        expect(tickLabel(CHART_STATS.mean, 5)).toBe('5');
    });

    test('plotPoints picks the statistic at each AC', () => {
        const points = chartPoints(
            [{ ac: 18, sample_size: 500, metrics: metrics(8, 0.4) }],
            { ac: 12, sampleSize: 500, metrics: metrics(14, 0.7) },
        );

        expect(plotPoints(points, CHART_STATS.hit)).toEqual([plot(12, 0.7), plot(18, 0.4)]);
        expect(plotPoints(points, CHART_STATS.mean)).toEqual([plot(12, 14), plot(18, 8)]);
    });

    test('plotPoints skips ACs where the statistic is empty', () => {
        const noAttacks = { ...metrics(9), hit_rate: null, crit_rate: null, miss_rate: null, nat1_rate: null };
        const points = chartPoints(
            [{ ac: 18, sample_size: 500, metrics: noAttacks }],
            { ac: 12, sampleSize: 500, metrics: metrics(14, 0.7) },
        );

        expect(plotPoints(points, CHART_STATS.hit)).toEqual([plot(12, 0.7)]);
        expect(plotPoints(points, CHART_STATS.mean)).toEqual([plot(12, 14), plot(18, 9)]);
        expect(plotPoints([points[1]], CHART_STATS.crit)).toEqual([]);
    });
});

describe('save statistics', () => {
    const saved = { ...metrics(22.3), failed_save_rate: 0.60288, mean_damage_per_save: 22.36398 };

    test('read their metrics, and show as a percentage and an average', () => {
        expect(SAVE_STAT_LIST.map((stat) => [stat.column, formatStat(stat, stat.value(saved))])).toEqual([
            ['Failed saves', '60.3%'],
            ['Damage per save', '22.36'],
        ]);
        expect(formatChange(SAVE_STAT_LIST[1], -1.234)).toBe('−1.23');
        expect(formatChange(SAVE_STAT_LIST[0], 0.05)).toBe('+5.0 pts');
    });

    test('an empty statistic shows as a dash, whatever its unit', () => {
        const none = metrics(5);

        expect(SAVE_STAT_LIST.map((stat) => formatStat(stat, stat.value(none)))).toEqual(['–', '–']);
        expect(formatStat(CHART_STATS.hit, null)).toBe('–');
        expect(formatStat(CHART_STATS.mean, null)).toBe('–');
    });
});
