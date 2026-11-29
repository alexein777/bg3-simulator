import { afterEach, describe, expect, test, vi } from 'vitest';

import type { TurnSimulationResponse } from '../../api/types';
import { blobText } from '../../test/blobText';
import { buildRequest } from './compile';
import { DEFAULT_RUN_SETTINGS, DEFAULT_SCENARIO, updateCharacter } from './model';
import { CHAMPION_FIGHTER, THIEF_ROGUE } from './presets';
import {
    REPORT_FORMAT,
    REPORT_VERSION,
    downloadHtml,
    reportData,
    reportFileName,
    reportInput,
    scriptSafeJson,
    slug,
} from './report';
import { newRunRecord, pinBaseline } from './runs';

const RESPONSE: TurnSimulationResponse = {
    sample_size: 10_000,
    seed: 42,
    metrics: {
        mean_damage: 16.21,
        stddev_damage: 6.9,
        median_damage: 16,
        p90_damage: 24,
        p95_damage: 27,
        max_damage: 45,
        total_damage: 162_088,
        zero_damage_rate: 0.061,
        hit_rate: 0.603,
        crit_rate: 0.049,
        miss_rate: 0.397,
        nat1_rate: 0.05,
        failed_save_rate: null,
        mean_damage_per_save: null,
    },
    damage_by_source: [],
};

const request = (build = THIEF_ROGUE.build) => buildRequest(build, DEFAULT_SCENARIO, DEFAULT_RUN_SETTINGS);
const rogue = newRunRecord(1, THIEF_ROGUE.build, DEFAULT_SCENARIO, request(), RESPONSE);
const fighter = newRunRecord(2, CHAMPION_FIGHTER.build, DEFAULT_SCENARIO, request(CHAMPION_FIGHTER.build), RESPONSE);
// Local time, as the file name uses.
const AT = new Date(2026, 10, 8, 9, 5);

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe('reportFileName', () => {
    test('names the build, A if any, the target AC and the local time', () => {
        expect(reportFileName({ run: rogue, baseline: null, generatedAt: AT })).toBe(
            'bg3-report-thief-rogue-4-ac16-2026-11-08-0905.html',
        );
        expect(reportFileName({ run: rogue, baseline: fighter, generatedAt: AT })).toBe(
            'bg3-report-thief-rogue-4-vs-champion-fighter-4-ac16-2026-11-08-0905.html',
        );
    });

    test.each([
        ['Thief Rogue 4', 'thief-rogue-4'],
        ['  Shadowheart: Cleric/Rogue!! ', 'shadowheart-cleric-rogue'],
        ['Astarion – Gloom Stalker', 'astarion-gloom-stalker'],
        ['Lae’zel Ñandú', 'lae-zel-nandu'],
        ['../../etc/passwd', 'etc-passwd'],
        ['火の魔法', 'build'],
        ['', 'build'],
        ['a'.repeat(39) + ' bcd', 'a'.repeat(39)],
    ])('slugs %j as %j', (text, expected) => {
        expect(slug(text)).toBe(expected);
    });
});

describe('scriptSafeJson', () => {
    test('nothing in it can end a <script> element, and it parses back unchanged', () => {
        const value = { name: '</script><script>alert("x")</script> & <!-- \u2028\u2029' };

        const json = scriptSafeJson(value);

        expect(json).not.toMatch(/[<>&\u2028\u2029]/);
        expect(JSON.parse(json)).toEqual(value);
    });
});

describe('reportData', () => {
    test('embeds what each run was and what it gave, without app-only fields', () => {
        const data = reportData({ run: rogue, baseline: fighter, generatedAt: new Date('2026-11-08T20:40:00Z') });

        expect(data).toEqual({
            format: REPORT_FORMAT,
            version: REPORT_VERSION,
            generatedAt: '2026-11-08T20:40:00.000Z',
            run: {
                build: THIEF_ROGUE.build,
                allyNextToTarget: true,
                request: rogue.request,
                response: RESPONSE,
                chart: { status: 'loading' },
            },
            a: {
                build: CHAMPION_FIGHTER.build,
                allyNextToTarget: true,
                request: fighter.request,
                response: RESPONSE,
                chart: { status: 'loading' },
            },
        });
        expect(reportData({ run: rogue, baseline: null, generatedAt: AT }).a).toBeNull();
    });

    test("a pinned A without a run yet isn't in the report", () => {
        const pinnedOnly = { build: CHAMPION_FIGHTER.build, record: null, error: null };

        expect(reportInput(rogue, pinnedOnly, AT).baseline).toBeNull();
        expect(reportInput(rogue, pinBaseline(fighter), AT).baseline).toBe(fighter);
        expect(reportInput(rogue, null, AT)).toEqual({ run: rogue, baseline: null, generatedAt: AT });
    });

    test('the label in the file name follows the build name', () => {
        const unnamed = newRunRecord(
            3,
            updateCharacter(THIEF_ROGUE.build, { name: '' }),
            DEFAULT_SCENARIO,
            request(),
            RESPONSE,
        );
        expect(reportFileName({ run: unnamed, baseline: null, generatedAt: AT })).toBe(
            'bg3-report-your-build-ac16-2026-11-08-0905.html',
        );
    });
});

describe('downloadHtml', () => {
    test('downloads the HTML through a temporary link, then frees the blob', async () => {
        vi.useFakeTimers();
        const createObjectURL = vi.fn((_blob: Blob) => 'blob:report');
        const revokeObjectURL = vi.fn();
        vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });
        const clicked: { download: string; href: string; attached: boolean }[] = [];
        const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
            this: HTMLAnchorElement,
        ) {
            clicked.push({ download: this.download, href: this.href, attached: this.isConnected });
        });

        downloadHtml('report.html', '<!doctype html><p>Hi</p>');

        expect(clicked).toEqual([{ download: 'report.html', href: 'blob:report', attached: true }]);
        expect(document.querySelector('a[download]')).toBeNull();
        expect(revokeObjectURL).not.toHaveBeenCalled();
        vi.runAllTimers();
        expect(revokeObjectURL).toHaveBeenCalledWith('blob:report');
        click.mockRestore();

        vi.useRealTimers();
        const blob = createObjectURL.mock.calls[0][0];
        expect(blob.type).toBe('text/html;charset=utf-8');
        expect(await blobText(blob)).toBe('<!doctype html><p>Hi</p>');
    });
});
