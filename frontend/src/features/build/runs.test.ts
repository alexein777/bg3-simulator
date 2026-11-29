import { describe, expect, test } from 'vitest';

import type { TurnSimulationRequest, TurnSimulationResponse } from '../../api/types';
import fixture from './fixtures/thief-rogue-4.request.json';
import { DEFAULT_SCENARIO, updateCharacter } from './model';
import { CHAMPION_FIGHTER, THIEF_ROGUE } from './presets';
import {
    baselineNeedsRun,
    jsonEqual,
    meanMargin,
    newRunRecord,
    pinBaseline,
    swapWithBaseline,
} from './runs';

const REQUEST = fixture as TurnSimulationRequest;
const RESPONSE: TurnSimulationResponse = {
    sample_size: 10_000,
    seed: 42,
    metrics: {
        mean_damage: 16.21,
        stddev_damage: 6.9,
        median_damage: 15,
        p90_damage: 25,
        p95_damage: 28,
        max_damage: 44,
        total_damage: 162_088,
        zero_damage_rate: 0.06,
        hit_rate: 0.6,
        crit_rate: 0.05,
        miss_rate: 0.4,
        nat1_rate: 0.05,
        failed_save_rate: null,
        mean_damage_per_save: null,
    },
    damage_by_source: [],
};

const rogueRun = (id = 1) => newRunRecord(id, THIEF_ROGUE.build, DEFAULT_SCENARIO, REQUEST, RESPONSE);

describe('jsonEqual', () => {
    test.each([
        [{ a: 1, b: [1, { c: 'x' }] }, { b: [1, { c: 'x' }], a: 1 }, true],
        [{ a: 1 }, { a: 2 }, false],
        [{ a: 1 }, { a: 1, b: 2 }, false],
        [{ a: 1, b: 2 }, { a: 1, c: 2 }, false],
        [[1, 2], [1, 2, 3], false],
        [[1], { 0: 1 }, false],
        [null, {}, false],
        [{ a: null }, { a: null }, true],
        ['16', 16, false],
    ])('jsonEqual(%j, %j) is %s', (a, b, equal) => {
        expect(jsonEqual(a, b)).toBe(equal);
    });
});

test("a run record keeps the build, the request, the ally setting and the build's name", () => {
    const record = rogueRun(7);

    expect(record).toMatchObject({
        id: 7,
        build: THIEF_ROGUE.build,
        request: REQUEST,
        label: 'Thief Rogue 4',
        targetAc: 16,
        allyNextToTarget: true,
        seed: 42,
        chart: { status: 'loading' },
    });
    const alone = { ...DEFAULT_SCENARIO, allyNextToTarget: false };
    expect(newRunRecord(7, THIEF_ROGUE.build, alone, REQUEST, RESPONSE).allyNextToTarget).toBe(false);
    const unnamed = updateCharacter(THIEF_ROGUE.build, { name: '  ' });
    expect(newRunRecord(8, unnamed, DEFAULT_SCENARIO, REQUEST, RESPONSE).label).toBe('Your build');
});

test('A reruns unless its last run used exactly the same request', () => {
    const baseline = pinBaseline(rogueRun());

    expect(baseline).toEqual({ build: THIEF_ROGUE.build, record: rogueRun(), error: null });
    expect(baselineNeedsRun(baseline, structuredClone(REQUEST))).toBe(false);
    expect(baselineNeedsRun(baseline, { ...REQUEST, target_ac: 18 })).toBe(true);
    expect(baselineNeedsRun(baseline, { ...REQUEST, seed: null })).toBe(true);
    expect(baselineNeedsRun({ ...baseline, record: null }, REQUEST)).toBe(true);
});

describe('swapWithBaseline', () => {
    const fighterRun = newRunRecord(2, CHAMPION_FIGHTER.build, DEFAULT_SCENARIO, REQUEST, RESPONSE);
    const baseline = pinBaseline(rogueRun());

    test('loads A into the editor, and pins the editor build with its run', () => {
        const swapped = swapWithBaseline({
            build: CHAMPION_FIGHTER.build,
            latest: fighterRun,
            baseline,
        });

        expect(swapped.build).toBe(THIEF_ROGUE.build);
        expect(swapped.latest).toEqual(rogueRun());
        expect(swapped.baseline).toEqual({ build: CHAMPION_FIGHTER.build, record: fighterRun, error: null });
    });

    test("doesn't keep a run of the build as it was before edits", () => {
        const edited = updateCharacter(CHAMPION_FIGHTER.build, { level: 5 });

        const swapped = swapWithBaseline({ build: edited, latest: fighterRun, baseline });

        expect(swapped.baseline).toEqual({ build: edited, record: null, error: null });
    });
});

describe('meanMargin', () => {
    test('is 1.96 standard errors of the average', () => {
        // 1.96 × 6.9 / √10,000
        expect(meanMargin(RESPONSE)).toBeCloseTo(0.13524, 5);
        expect(meanMargin({ ...RESPONSE, sample_size: 100 })).toBeCloseTo(1.3524, 4);
    });

    test('is zero when every turn deals the same damage, and absent below two turns', () => {
        const constant = { ...RESPONSE, metrics: { ...RESPONSE.metrics, stddev_damage: 0 } };
        expect(meanMargin(constant)).toBe(0);
        expect(meanMargin({ ...RESPONSE, sample_size: 1 })).toBeNull();
    });
});
