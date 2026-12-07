import { describe, expect, test } from 'vitest';

import type { TurnMetrics, TurnSimulationResponse } from '../../api/types';
import { DISCLAIMER, RULES_SOURCE_URL } from '../../site/config';
import { BUILD, versionText } from '../../site/version';
import { chartAcs, type AcChartData } from './acChart';
import { buildRequest } from './compile';
import {
    DEFAULT_RUN_SETTINGS,
    DEFAULT_SCENARIO,
    addSpell,
    setSpell,
    setSpellSlot,
    updateCharacter,
    updateCustomSave,
    updateCustomSpell,
    updateSpellBonuses,
    updateTargetSave,
    updateTurn,
    updateWeaponBonuses,
    type Build,
} from './model';
import { AGONISING_WARLOCK, CHAMPION_FIGHTER, THIEF_ROGUE } from './presets';
import { renderReport, statTabCss } from './renderReport';
import { REPORT_DATA_ID, reportData, type ReportInput } from './report';
import { newRunRecord, type RunRecord } from './runs';

function metrics(mean: number, overrides: Partial<TurnMetrics> = {}): TurnMetrics {
    return {
        mean_damage: mean,
        stddev_damage: 6.9,
        median_damage: 16,
        p90_damage: 24,
        p95_damage: 27,
        max_damage: 45,
        total_damage: mean * 10_000,
        zero_damage_rate: 0.06,
        hit_rate: 0.6,
        crit_rate: 0.05,
        miss_rate: 0.4,
        nat1_rate: 0.05,
        failed_save_rate: null,
        mean_damage_per_save: null,
        ...overrides,
    };
}

/** A finished run at AC 16, charted with damage falling by 0.5 per AC. */
function finishedRun(build: Build, mean: number, overrides: Partial<TurnMetrics> = {}): RunRecord {
    const response: TurnSimulationResponse = {
        sample_size: 10_000,
        seed: 42,
        metrics: metrics(mean, overrides),
        damage_by_source: [
            { kind: 'class_feature', name: 'Sneak Attack', mean_damage: 7.14 },
            { kind: 'weapon', name: 'Dagger (main hand)', mean_damage: 1.5 },
        ],
    };
    const record = newRunRecord(1, build, DEFAULT_SCENARIO, buildRequest(build, DEFAULT_SCENARIO, DEFAULT_RUN_SETTINGS), response);
    const chart: AcChartData = {
        status: 'ready',
        turnsPerAc: 10_000,
        points: chartAcs(16).map((ac) => ({
            ac,
            sampleSize: 10_000,
            metrics: metrics(mean - (ac - 16) / 2, overrides),
        })),
    };
    return { ...record, chart };
}

const ROGUE = finishedRun(THIEF_ROGUE.build, 16.21);
const FIGHTER = finishedRun(CHAMPION_FIGHTER.build, 10.5, { zero_damage_rate: 0.35, hit_rate: 0.65 });
const AT = new Date(2026, 10, 8, 21, 40);

function render(input: ReportInput): { html: string; doc: Document } {
    const html = renderReport(input);
    return { html, doc: new DOMParser().parseFromString(html, 'text/html') };
}

/** The visible text, with a space between elements (the markup has no whitespace between tags). */
function text(element: Element | null | undefined): string | undefined {
    if (!element) {
        return undefined;
    }
    const parts: string[] = [];
    const walker = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        parts.push(node.textContent ?? '');
    }
    return parts.join(' ').replace(/\s+/g, ' ').trim();
}
const section = (doc: Document, name: string) => doc.querySelector(`section[aria-label="${name}"]`);

test('a spell caster reports its spellcasting and each cast as it ran', () => {
    const warlock = finishedRun(AGONISING_WARLOCK.build, 11.87);

    const { doc } = render({ run: warlock, baseline: null, generatedAt: AT });

    const build = section(doc, 'Build: Agonising Warlock 5');
    const facts = text(build?.querySelector('.report-facts'));
    expect(facts).toContain('Spellcasting ability Charisma: spell attacks +7 to hit');
    expect(facts).toContain('Agonising Blast (Charisma on each Eldritch Blast beam)');
    expect(text(build?.querySelector('.attack-card'))).toBe(
        '1 Eldritch Blast Action +7 to hit · 1d10 + 4 force 2 beams, each rolls to hit',
    );
});

test('the build lists its other bonuses, and its spell numbers and casts include them', () => {
    const geared = updateWeaponBonuses(
        updateSpellBonuses(AGONISING_WARLOCK.build, {
            toHit: [{ name: 'Arcane Acuity', count: 0, die: 'd4', flat: 3 }],
            saveDc: [{ name: 'Arcane Acuity', flat: 3 }],
            extraDamage: [{ name: 'Staff of Fire', count: 1, die: 'd4', flat: 0, damageType: 'fire' }],
        }),
        {
            toHit: [{ name: '', count: 1, die: 'd4', flat: 0 }],
            extraDamage: [{ name: '', count: 0, die: 'd4', flat: 2, damageType: 'radiant' }],
        },
    );

    const { doc } = render({ run: finishedRun(geared, 14.2), baseline: null, generatedAt: AT });

    const build = section(doc, 'Build: Agonising Warlock 5');
    const facts = [...(build?.querySelectorAll('.report-facts') ?? [])].map((list) => text(list)).join(' | ');
    expect(facts).toContain('Spellcasting ability Charisma: spell attacks +10 to hit, spell save DC 18');
    expect(facts).toContain('Weapon attacks +1d4 to hit, +2 radiant');
    expect(facts).toContain('Spells Arcane Acuity +3 to hit, Arcane Acuity +3 save DC, Staff of Fire +1d4 fire');
    // The card lists the bonuses it got, in small print.
    expect(text(build?.querySelector('.attack-card'))).toBe(
        '1 Eldritch Blast Action +10 to hit · 1d10 + 4 force + 1d4 fire 2 beams, each rolls to hit ' +
            'Bonuses: Arcane Acuity +3 to hit · Staff of Fire +1d4 fire',
    );
    expect(text(build?.querySelector('.attack-card .attack-bonuses'))).toBe(
        'Bonuses: Arcane Acuity +3 to hit · Staff of Fire +1d4 fire',
    );
    // Without bonuses, both groups say so.
    const plain = render({ run: finishedRun(AGONISING_WARLOCK.build, 11.87), baseline: null, generatedAt: AT });
    const plainFacts = [...(section(plain.doc, 'Build: Agonising Warlock 5')?.querySelectorAll('.report-facts') ?? [])]
        .map((list) => text(list))
        .join(' | ');
    expect(plainFacts).toContain('Weapon attacks None Spells None');
});

test('a custom spell attack reports its own numbers and says it is custom', () => {
    const typed = updateCustomSpell(setSpell(AGONISING_WARLOCK.build, 'attack-1', 'custom'), 'attack-1', {
        name: 'Witch Bolt',
        dice: 2,
        die: 'd12',
        damageType: 'lightning',
        attackRolls: 3,
    });
    const run = finishedRun(typed, 14.2);

    const { doc } = render({ run, baseline: null, generatedAt: AT });

    expect(text(section(doc, 'Build: Agonising Warlock 5')?.querySelector('.attack-card'))).toBe(
        '1 Witch Bolt Action +7 to hit · 2d12 lightning 3 attack rolls, each rolls to hit Custom spell attack',
    );
});

test("the conditions name the target's defenses", () => {
    const scenario = {
        ...DEFAULT_SCENARIO,
        defenses: [
            { damageType: 'fire' as const, defense: 'vulnerable' as const },
            { damageType: 'piercing' as const, defense: 'resistant' as const },
        ],
    };
    const run = newRunRecord(
        1,
        THIEF_ROGUE.build,
        scenario,
        buildRequest(THIEF_ROGUE.build, scenario, DEFAULT_RUN_SETTINGS),
        ROGUE.response,
    );

    const { doc } = render({ run, baseline: null, generatedAt: AT });

    expect(text(doc.querySelector('.report-conditions'))).toBe(
        'vs AC 16 · resists piercing; vulnerable to fire · an ally next to the target · 10,000 turns · seed 42',
    );
});

test('a save spell reports its DC, and the conditions name the save bonuses', () => {
    let build = addSpell(updateTurn(AGONISING_WARLOCK.build, { actionSurge: true }));
    build = updateCustomSave(setSpell(build, 'attack-2', 'custom_save'), 'attack-2', {
        name: 'Fireball',
        dice: 8,
        die: 'd6',
        damageType: 'fire',
    });
    const withSaves = (scenario: typeof DEFAULT_SCENARIO) =>
        newRunRecord(1, build, scenario, buildRequest(build, scenario, DEFAULT_RUN_SETTINGS), ROGUE.response);

    const { doc } = render({ run: withSaves(updateTargetSave(DEFAULT_SCENARIO, 'dexterity', 2)), baseline: null, generatedAt: AT });

    const section = doc.querySelector('section[aria-label="Build: Agonising Warlock 5"]');
    const cards = [...(section?.querySelectorAll('.attack-card') ?? [])].map(text);
    expect(cards[1]).toBe(
        '2 Fireball Action DC 15 Dexterity save · 8d6 fire Custom saving throw spell Half damage on a success',
    );
    expect(text(section?.querySelector('.report-facts'))).toContain(
        'Spellcasting ability Charisma: spell attacks +7 to hit, spell save DC 15',
    );
    expect(text(doc.querySelector('.report-conditions'))).toBe(
        'vs AC 16 · no resistances · saves DEX +2 · an ally next to the target · 10,000 turns · seed 42',
    );
    // A turn with saves says so even when every bonus is +0.
    const plain = render({ run: withSaves(DEFAULT_SCENARIO), baseline: null, generatedAt: AT });
    expect(text(plain.doc.querySelector('.report-conditions'))).toContain('no resistances · save bonuses +0 ·');
});

test('a catalog save spell reports its save, slot and the target health it needs', () => {
    let toll = setSpell(addSpell(updateTurn(AGONISING_WARLOCK.build, { actionSurge: true })), 'attack-2', 'toll_the_dead');
    toll = setSpellSlot(setSpell(toll, 'attack-1', 'fireball'), 'attack-1', 4);
    const scenario = { ...DEFAULT_SCENARIO, targetHurt: false };
    const run = newRunRecord(1, toll, scenario, buildRequest(toll, scenario, DEFAULT_RUN_SETTINGS), ROGUE.response);

    const { doc } = render({ run, baseline: null, generatedAt: AT });

    const cards = [...doc.querySelectorAll('section[aria-label="Build: Agonising Warlock 5"] .attack-card')].map(text);
    expect(cards).toEqual([
        '1 Fireball Action DC 15 Dexterity save · 9d6 fire Saving throw Half damage on a success Level 4 slot',
        '2 Toll the Dead Action DC 15 Wisdom save · 2d8 necrotic Saving throw No damage on a success',
    ]);
    expect(text(doc.querySelector('.report-conditions'))).toContain('save bonuses +0 · a target at full health ·');
});

test('the report names the mark on the target, and the cards it adds to', () => {
    const hexed = updateTurn(AGONISING_WARLOCK.build, { mark: 'hex' });
    const { doc } = render({ run: finishedRun(hexed, 16.5), baseline: null, generatedAt: AT });
    const build = doc.querySelector('section[aria-label="Build: Agonising Warlock 5"]');

    expect(text(build?.querySelector('.attack-card'))).toBe(
        '1 Eldritch Blast Action +7 to hit · 1d10 + 4 force + 1d6 necrotic 2 beams, each rolls to hit Hex +1d6',
    );
    expect(text(build ?? undefined)).toContain('Mark on the target Hex (+1d6 necrotic on every hit from an attack roll)');
});

test('a leveled spell shows its slot in the report', () => {
    const ray = setSpellSlot(setSpell(AGONISING_WARLOCK.build, 'attack-1', 'scorching_ray'), 'attack-1', 4);
    const { doc } = render({ run: finishedRun(ray, 20), baseline: null, generatedAt: AT });

    expect(text(doc.querySelector('section[aria-label="Build: Agonising Warlock 5"] .attack-card'))).toBe(
        '1 Scorching Ray Action +7 to hit · 2d6 fire 5 rays, each rolls to hit Level 4 slot',
    );
});

describe('a turn of only saves, compared with an attacking A', () => {
    const fireball = updateCustomSave(setSpell(AGONISING_WARLOCK.build, 'attack-1', 'custom_save'), 'attack-1', {
        name: 'Fireball',
        dice: 8,
        die: 'd6',
        damageType: 'fire',
    });
    const caster = finishedRun(fireball, 22.36, {
        hit_rate: null,
        crit_rate: null,
        miss_rate: null,
        nat1_rate: null,
        failed_save_rate: 0.603,
        mean_damage_per_save: 22.36,
    });
    const { doc } = render({ run: caster, baseline: FIGHTER, generatedAt: AT });

    test('shows the saving throw tiles, and no hit or crit chance', () => {
        const results = section(doc, 'Results');
        const tiles = (label: string) =>
            [...(results?.querySelectorAll(`dl[aria-label="${label}"] .stat`) ?? [])].map(text);

        expect(tiles('Saving throw statistics')).toEqual([
            'Failed saves 60.3% per save, the same at every AC',
            'Damage per save 22.36 after halving and resistances',
        ]);
        expect(tiles('Turn statistics').slice(4)).toEqual([
            'Hit chance – no attack rolls',
            'Crit chance – no attack rolls',
        ]);
    });

    test('compares the save statistics too, with a dash where a run has none', () => {
        const rows = [...(section(doc, 'Compared with A')?.querySelectorAll('tbody tr') ?? [])];
        const row = (n: number) => [text(rows[n].querySelector('th')), ...[...rows[n].querySelectorAll('td')].map(text)];

        expect(rows).toHaveLength(10);
        expect(row(5)).toEqual(['Hit chance Chance that an attack hits', '–', '65.0%', '–']);
        expect(row(8)).toEqual(['Failed saves Chance that the target fails a save', '60.3%', '–', '–']);
        expect(row(9)[1]).toBe('22.36');
    });

    test('says why there is no hit chance chart, and its table has dashes', () => {
        const charts = section(doc, 'Across target ACs');
        const hit = charts?.querySelector('.report-stat-chart[data-stat="hit"]');

        expect(hit?.querySelector('svg')).toBeNull();
        expect(text(hit?.querySelector('.chart-placeholder'))).toBe(
            "Agonising Warlock 5's turn makes no attack rolls, so it has no hit chance.",
        );
        expect(charts?.querySelector('.report-stat-chart[data-stat="mean"] svg')).not.toBeNull();
        const table = charts?.querySelector('.report-table[data-stat="crit"]');
        const cells = [...(table?.querySelectorAll('tbody tr') ?? [])].map((tr) =>
            [...tr.querySelectorAll('td')].map(text),
        );
        expect(cells[0]).toEqual(['–', '5.0%', '–']);
    });
});

describe('a report with A', () => {
    const { html, doc } = render({ run: ROGUE, baseline: FIGHTER, generatedAt: AT });

    test('is a standalone document: inlined styles, and no script but its data', () => {
        expect(html.startsWith('<!doctype html>\n<html lang="en">')).toBe(true);
        expect(doc.title).toBe('Thief Rogue 4 vs AC 16 · BG3 Simulator report');
        expect(doc.querySelector('style')?.textContent).toContain('.headline-value');
        expect(doc.querySelector('style')?.textContent).toContain('.report-charts');
        expect(doc.querySelectorAll('link, img, iframe')).toHaveLength(0);
        const scripts = [...doc.querySelectorAll('script')];
        expect(scripts.map((script) => script.type)).toEqual(['application/json']);
    });

    test('says what ran, under which conditions, and when', () => {
        expect(text(doc.querySelector('h1'))).toBe('Thief Rogue 4');
        expect(text(doc.querySelector('.report-header'))).toContain(
            'vs AC 16 · no resistances · an ally next to the target · 10,000 turns · seed 42',
        );
        expect(text(doc.querySelector('.report-header'))).toContain('Compared with A: Champion Fighter 4');
        expect(text(doc.querySelector('.report-header'))).toContain('Saved 8 Nov 2026, 21:40');
    });

    test('leads with the average, its margin, the change against A and the stats', () => {
        const results = section(doc, 'Results');
        expect(text(results?.querySelector('.headline'))).toBe('16.21 ±0.14 average damage per turn');
        expect(text(results?.querySelector('.delta'))).toBe('+5.71 vs A (Champion Fighter 4: 10.50)');
        expect(results?.querySelector('.delta')?.classList.contains('delta-up')).toBe(true);
        expect([...(results?.querySelectorAll('.stat dt') ?? [])].map(text)).toEqual([
            'Typical turn',
            'Good turn',
            'Best turn',
            'Whiffed turns',
            'Hit chance',
            'Crit chance',
        ]);
    });

    test('compares every statistic with A; fewer whiffed turns count as better', () => {
        const rows = [...(section(doc, 'Compared with A')?.querySelectorAll('tbody tr') ?? [])];
        expect(rows).toHaveLength(8);
        const row = (n: number) => [...rows[n].querySelectorAll('td')].map((cell) => [text(cell), cell.className]);
        expect(row(0)).toEqual([['16.21', ''], ['10.50', ''], ['+5.71', 'change-better']]);
        expect(row(1)).toEqual([['16', ''], ['16', ''], ['±0.0', 'change-same']]);
        expect(row(5)).toEqual([['60.0%', ''], ['65.0%', ''], ['−5.0 pts', 'change-worse']]);
        expect(row(7)).toEqual([['6.0%', ''], ['35.0%', ''], ['−29.0 pts', 'change-better']]);
        expect(text(rows[7].querySelector('th'))).toBe('Whiffed turns Turns that deal no damage');
    });

    test('has every statistic against AC, with tabs that switch them without JavaScript', () => {
        const charts = section(doc, 'Across target ACs');
        expect(text(charts?.querySelector('.panel-subtitle'))).toBe(
            'Each statistic from AC 10 to 36. Pick one under the chart.',
        );
        const tabs = [...(charts?.querySelectorAll<HTMLInputElement>('input[name="report-statistic"]') ?? [])];
        expect(tabs.map((tab) => tab.value)).toEqual(['mean', 'median', 'p90', 'p95', 'max', 'hit', 'crit', 'whiffed']);
        expect(tabs.filter((tab) => tab.checked).map((tab) => tab.value)).toEqual(['mean']);

        const blocks = [...(charts?.querySelectorAll('.report-stat-chart') ?? [])];
        expect(blocks.map((block) => block.getAttribute('data-stat'))).toEqual(tabs.map((tab) => tab.value));
        for (const block of blocks) {
            const svgs = [...block.querySelectorAll('svg')];
            expect(svgs.map((svg) => svg.getAttribute('class'))).toEqual(['report-chart-wide', 'report-chart-narrow']);
            expect(svgs.every((svg) => svg.querySelector('.chart-line-previous') !== null)).toBe(true);
        }
        const gradients = [...doc.querySelectorAll('linearGradient')].map((gradient) => gradient.id);
        expect(new Set(gradients).size).toBe(16);
        expect(text(blocks[0].querySelector('.chart-readout'))).toBe(
            'AC 16 · your target 16.21 damage per turn A 10.50 (+5.71)',
        );

        const tables = [...(charts?.querySelectorAll('table') ?? [])];
        expect(tables).toHaveLength(8);
        expect(text(tables[5].querySelector('caption'))).toBe('Hit chance vs AC');
        expect([...tables[0].querySelectorAll('thead th')].map(text)).toEqual(['AC', 'DPT', 'A', 'Change']);
        expect(tables[0].querySelectorAll('tbody tr')).toHaveLength(chartAcs(16).length);
        expect(text(tables[0].querySelector('tr.is-target'))).toBe('16 16.21 10.50 +5.71');
        expect(text(charts?.querySelector('.chart-legend'))).toBe('Thief Rogue 4 A: Champion Fighter 4 Your target');
    });

    test('details both builds, with each attack as it ran', () => {
        const build = section(doc, 'Build: Thief Rogue 4');
        expect(text(build?.querySelector('.panel-subtitle'))).toBe('Level 4 · Proficiency +2');
        expect([...(build?.querySelectorAll('.stat') ?? [])].map(text)).toContain('Dexterity 18 +4 modifier');
        const facts = text(build?.querySelector('.report-facts'));
        expect(facts).toContain('Sneak Attack 2d6 (Rogue 3–4)');
        expect(facts).toContain('Other features Fast Hands (an extra bonus action)');
        expect(facts).toContain('Feats None');
        expect(text(build)).toContain('Main hand Dagger +1 · 1d4 piercing · Finesse, Light');

        const cards = [...(build?.querySelectorAll('.attack-card') ?? [])].map(text);
        expect(cards).toEqual([
            '1 Main hand: Dagger +1 Action +7 to hit · 1d4 + 5 piercing Sneak Attack 2d6 on a hit',
            '2 Off hand: Dagger +1 Bonus action +7 to hit · 1d4 + 1 piercing Sneak Attack 2d6 if not used yet',
            '3 Off hand: Dagger +1 Bonus action +7 to hit · 1d4 + 1 piercing Sneak Attack 2d6 if not used yet',
        ]);

        const a = section(doc, 'A: Champion Fighter 4');
        expect(text(a)).toContain('Fighting style Great Weapon Fighting: reroll 1s and 2s');
        expect(text(a)).toContain('Feats Savage Attacker');
        expect(text(a)).toContain('Off hand Empty');
        expect(text(a?.querySelector('.attack-card'))).toBe(
            '1 Main hand: Greataxe +1 Action +8 to hit · 1d12 + 6 slashing Crits on 19–20 ' +
                'Great Weapon Fighting Savage Attacker',
        );
    });

    test('explains its numbers', () => {
        const about = text(section(doc, 'About these numbers'));
        expect(about).toContain('The ± after the average is its 95% margin from dice luck');
        expect(about).toContain('Seed 42: running this build again with the same seed and settings repeats');
        expect(about).toContain('A ran under the same target, seed and turns.');
    });

    test('credits its rules, says which version made it, and carries the disclaimer', () => {
        const about = section(doc, 'About these numbers');

        expect(about?.querySelector('a')?.getAttribute('href')).toBe(RULES_SOURCE_URL);
        expect(text(about)).toContain("as researched on bg3.wiki , the community wiki.");
        expect(text(about)).toContain(`Made with BG3 Simulator. ${versionText(BUILD)}.`);
        expect(text(about)).toContain(DISCLAIMER);
    });

    test('embeds its data, which reads back as it was', () => {
        const embedded = doc.getElementById(REPORT_DATA_ID)?.textContent ?? '';
        expect(JSON.parse(embedded)).toEqual(
            JSON.parse(JSON.stringify(reportData({ run: ROGUE, baseline: FIGHTER, generatedAt: AT }))),
        );
    });
});

describe('a report without A', () => {
    test('has no comparison, and says when the chart is missing', () => {
        const unseeded = { ...ROGUE, seed: null, allyNextToTarget: false };
        const failed: RunRecord = { ...unseeded, chart: { status: 'error', message: 'Backend down' } };

        const { doc } = render({ run: failed, baseline: null, generatedAt: AT });

        expect(section(doc, 'Compared with A')).toBeNull();
        expect(doc.querySelector('.delta')).toBeNull();
        expect(text(doc.querySelector('.report-header'))).toContain('no ally next to the target · 10,000 turns · random seed');
        expect(text(section(doc, 'Across target ACs'))).toContain("Couldn't chart damage vs AC. Backend down");
        expect(text(section(doc, 'About these numbers'))).toContain('No seed was set');
        expect(text(section(doc, 'About these numbers'))).not.toContain('A ran under');

        const charted = render({ run: ROGUE, baseline: null, generatedAt: AT }).doc;
        expect([...charted.querySelectorAll('table')[0].querySelectorAll('thead th')].map(text)).toEqual(['AC', 'DPT']);
        expect(charted.querySelector('.chart-line-previous')).toBeNull();
    });
});

describe('untrusted text', () => {
    test("a build name can't add markup or scripts", () => {
        const name = '</script><script>alert(1)</script><img src=x onerror=alert(2)>';
        const build = updateCharacter(THIEF_ROGUE.build, { name });
        const { doc } = render({ run: finishedRun(build, 12), baseline: null, generatedAt: AT });

        expect(text(doc.querySelector('h1'))).toBe(name);
        expect(doc.querySelectorAll('script')).toHaveLength(1);
        expect(doc.querySelectorAll('img')).toHaveLength(0);
        expect(JSON.parse(doc.getElementById(REPORT_DATA_ID)?.textContent ?? '').run.build.character.name).toBe(name);
    });

    test("a run whose build and request disagree isn't reported", () => {
        const broken = { ...ROGUE, build: CHAMPION_FIGHTER.build };
        expect(() => renderReport({ run: broken, baseline: null, generatedAt: AT })).toThrow(
            "The run's build and request list different attacks",
        );
    });
});

test('the tab rules show exactly the checked statistic', () => {
    const css = statTabCss();
    expect(css).toContain(".report-charts [data-stat='mean'] { display: grid; }");
    expect(css).toContain(".report-charts:has(input[value='whiffed']:checked) [data-stat='whiffed'] { display: grid; }");
    expect(css.match(/:checked\) \[data-stat='/g)).toHaveLength(8);
});
