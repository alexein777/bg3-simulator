// Download a run as one self-contained HTML report (E1). This module holds the
// parts that don't need React: what a report covers, the data it embeds, its
// file name, and the download. components/RunReport.tsx is the document, and
// renderReport.tsx renders it with the app's CSS (lazy-loaded on download).
import type { Baseline, RunRecord } from './runs';

export const REPORT_FORMAT = 'bg3-simulator-report';
export const REPORT_VERSION = 1;
/** The id of the report's `<script type="application/json">` with its data. */
export const REPORT_DATA_ID = 'bg3-simulator-report-data';

/** A report covers the latest run, and A's run when A has one. */
export type ReportInput = {
    run: RunRecord;
    baseline: RunRecord | null;
    generatedAt: Date;
};

export function reportInput(run: RunRecord, baseline: Baseline | null, generatedAt: Date): ReportInput {
    return { run, baseline: baseline?.record ?? null, generatedAt };
}

/** Everything needed to show a run again: what it was, and what it gave. */
export type ReportRun = Pick<RunRecord, 'build' | 'allyNextToTarget' | 'request' | 'response' | 'chart'>;

/** The machine-readable copy embedded in a report, for reopening it later. */
export type ReportData = {
    format: typeof REPORT_FORMAT;
    version: typeof REPORT_VERSION;
    generatedAt: string;
    run: ReportRun;
    /** The pinned build A's run under the same conditions, if any. */
    a: ReportRun | null;
};

function reportRun({ build, allyNextToTarget, request, response, chart }: RunRecord): ReportRun {
    return { build, allyNextToTarget, request, response, chart };
}

export function reportData({ run, baseline, generatedAt }: ReportInput): ReportData {
    return {
        format: REPORT_FORMAT,
        version: REPORT_VERSION,
        generatedAt: generatedAt.toISOString(),
        run: reportRun(run),
        a: baseline === null ? null : reportRun(baseline),
    };
}

/**
 * JSON that can sit inside a `<script>` element: "<" is escaped, so a build
 * name like "</script>" can't end the element early. ">", "&" and the
 * JavaScript line separators are escaped too, as JSON allows.
 */
export function scriptSafeJson(value: unknown): string {
    return JSON.stringify(value)
        .replace(/</g, '\\u003c')
        .replace(/>/g, '\\u003e')
        .replace(/&/g, '\\u0026')
        .replace(/\u2028/g, '\\u2028')
        .replace(/\u2029/g, '\\u2029');
}

const MAX_SLUG_LENGTH = 40;

/** "Thief Rogue 4" -> "thief-rogue-4"; accents dropped; "build" if nothing is left. */
export function slug(text: string): string {
    const words = text
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+/, '')
        .slice(0, MAX_SLUG_LENGTH)
        .replace(/-+$/, '');
    return words || 'build';
}

const twoDigits = (value: number) => String(value).padStart(2, '0');

/** e.g. "bg3-report-thief-rogue-4-vs-champion-fighter-4-ac16-2026-11-08-2140.html", in local time. */
export function reportFileName({ run, baseline, generatedAt: at }: ReportInput): string {
    const names = baseline === null ? [slug(run.label)] : [slug(run.label), 'vs', slug(baseline.label)];
    const date = `${at.getFullYear()}-${twoDigits(at.getMonth() + 1)}-${twoDigits(at.getDate())}`;
    const time = `${twoDigits(at.getHours())}${twoDigits(at.getMinutes())}`;
    return `bg3-report-${names.join('-')}-ac${run.targetAc}-${date}-${time}.html`;
}

/** "8 Nov 2026, 21:40", in local time. */
export function formatGeneratedAt(at: Date): string {
    return at.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
}

// Some browsers start the download only after click() returns.
const REVOKE_AFTER_MS = 60_000;

/** Save `html` to the device as `fileName`, through a temporary download link. */
export function downloadHtml(fileName: string, html: string): void {
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.hidden = true;
    document.body.append(link);
    try {
        link.click();
    } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
    }
}
