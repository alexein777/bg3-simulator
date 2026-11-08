// Render the report to one HTML string, with every style inlined. Imported
// lazily on the first download, so react-dom/server and the inlined CSS stay
// out of the app's main bundle.
import { renderToStaticMarkup } from 'react-dom/server';

import appCss from '../../styles.css?raw';
import { CHART_STAT_LIST } from './acChart';
import { RunReport } from './components/RunReport';
import type { ReportInput } from './report';
import reportCss from './report.css?raw';

/**
 * Show only the statistic whose tab is checked. Without :has(), the first
 * rule leaves DPT shown.
 */
export function statTabCss(): string {
    const shown = CHART_STAT_LIST.map(
        ({ id }) => `.report-charts:has(input[value='${id}']:checked) [data-stat='${id}'] { display: grid; }`,
    );
    return [
        ".report-charts [data-stat] { display: none; }",
        ".report-charts [data-stat='mean'] { display: grid; }",
        '.report-charts:has(input:checked) [data-stat] { display: none; }',
        ...shown,
    ].join('\n');
}

/** The complete, standalone report document. */
export function renderReport(input: ReportInput): string {
    const css = [appCss, reportCss, statTabCss()].join('\n');
    return `<!doctype html>\n${renderToStaticMarkup(<RunReport input={input} css={css} />)}`;
}
