// The whole site through its entry point: pages, navigation, footer, and the
// simulator opened from the Welcome page (roadmap L4a).
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import type { AcSweepRequest, TurnMetrics } from './api/types';
import App from './App';
import { DISCLAIMER, SITE, type SiteConfig } from './site/config';
import { BUILD, versionText } from './site/version';

const METRICS: TurnMetrics = {
    mean_damage: 12.34,
    stddev_damage: 6.1,
    median_damage: 12,
    p90_damage: 20,
    p95_damage: 23,
    max_damage: 40,
    total_damage: 123_400,
    zero_damage_rate: 0.08,
    hit_rate: 0.6,
    crit_rate: 0.05,
    miss_rate: 0.4,
    nat1_rate: 0.05,
    failed_save_rate: null,
    mean_damage_per_save: null,
};

/** /health answers ok; every run averages 12.34; sweeps answer every AC. */
function stubApi() {
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string, init?: RequestInit) => {
            const body = url.endsWith('/health')
                ? { status: 'ok' }
                : url.endsWith('/sweep/ac')
                  ? {
                        seed: 42,
                        rows: (JSON.parse(init?.body as string) as AcSweepRequest).ac_values.map((ac) => ({
                            ac,
                            sample_size: 10_000,
                            metrics: METRICS,
                        })),
                    }
                  : { sample_size: 10_000, seed: 42, metrics: METRICS, damage_by_source: [] };
            return { ok: true, status: 200, headers: new Headers(), json: async () => body };
        }),
    );
}

function openAt(path: string, site: SiteConfig = SITE) {
    window.history.replaceState(null, '', path);
    return render(<App site={site} />);
}

const heading = () => screen.getByRole('heading', { level: 1 });
const siteNav = () => screen.getByRole('navigation', { name: 'Site' });

beforeEach(() => {
    vi.stubGlobal('scrollTo', vi.fn());
    stubApi();
});

describe('pages', () => {
    test.each([
        ['/', 'How hard does your build really hit?', "Damage per turn for Baldur's Gate 3 builds · BG3 Simulator"],
        ['/guide', 'Guide', 'Guide · BG3 Simulator'],
        ['/simulator', 'Damage per turn', 'Simulator · BG3 Simulator'],
        ['/donate', 'Support the simulator', 'Donate · BG3 Simulator'],
        ['/privacy', 'Privacy', 'Privacy · BG3 Simulator'],
        ['/no-such-page', 'Page not found', 'Page not found · BG3 Simulator'],
    ])('%s shows its page and title', async (path, title, documentTitle) => {
        openAt(path);

        expect(heading()).toHaveTextContent(title);
        await waitFor(() => expect(document.title).toBe(documentTitle));
    });

    test('the navigation marks the current page, and its links move between pages', async () => {
        const user = userEvent.setup();
        openAt('/');
        expect(screen.getByRole('link', { name: 'BG3 Simulator' })).toHaveAttribute('aria-current', 'page');
        expect(within(siteNav()).getAllByRole('link').map((link) => link.textContent)).toEqual([
            'Guide',
            'Simulator',
            'Donate',
        ]);

        await user.click(within(siteNav()).getByRole('link', { name: 'Donate' }));

        expect(heading()).toHaveTextContent('Support the simulator');
        expect(window.location.pathname).toBe('/donate');
        expect(within(siteNav()).getByRole('link', { name: 'Donate' })).toHaveAttribute('aria-current', 'page');
        expect(screen.getByRole('link', { name: 'BG3 Simulator' })).not.toHaveAttribute('aria-current');
        expect(screen.getByRole('main')).toHaveFocus();
    });

    test('the Welcome page links to the guide', async () => {
        const user = userEvent.setup();
        openAt('/');

        await user.click(screen.getByRole('link', { name: 'Read the guide' }));

        expect(heading()).toHaveTextContent('Guide');
        expect(within(siteNav()).getByRole('link', { name: 'Guide' })).toHaveAttribute('aria-current', 'page');
    });

    test('the not-found page links back home and to the simulator', async () => {
        const user = userEvent.setup();
        openAt('/old/link');

        await user.click(screen.getByRole('link', { name: 'Go to the home page' }));

        expect(heading()).toHaveTextContent('How hard does your build really hit?');
    });
});

describe('footer', () => {
    test.each(['/', '/guide', '/simulator', '/donate', '/privacy', '/missing'])(
        'on %s: the disclaimer, the rules credit, feedback, its links and the version',
        (path) => {
            openAt(path);
            const footer = screen.getByRole('contentinfo');

            expect(DISCLAIMER).toBe(
                'Unofficial fan project. Not affiliated with or endorsed by Larian Studios or Wizards of the Coast. ' +
                    "Baldur's Gate is a trademark of Wizards of the Coast.",
            );
            expect(footer).toHaveTextContent(DISCLAIMER);
            expect(footer).toHaveTextContent(versionText(BUILD));
            expect(within(footer).getByRole('link', { name: 'bg3.wiki' })).toHaveAttribute('href', 'https://bg3.wiki/');
            expect(footer).toHaveTextContent(
                'Found a bug or have an idea? Open an issue on GitHub, or email a.mladenovic96@gmail.com.',
            );
            expect(within(footer).getByRole('link', { name: 'Open an issue on GitHub' })).toHaveAttribute(
                'href',
                'https://github.com/alexein777/bg3-simulator/issues',
            );
            expect(within(footer).getByRole('link', { name: 'a.mladenovic96@gmail.com' })).toHaveAttribute(
                'href',
                'mailto:a.mladenovic96@gmail.com',
            );
            const links = within(within(footer).getByRole('navigation')).getAllByRole('link');
            expect(links.map((link) => link.textContent)).toEqual(['Privacy', 'Donate', 'Source code']);
            expect(links[2]).toHaveAttribute('href', 'https://github.com/alexein777/bg3-simulator');
        },
    );
});

describe('the simulator from other pages', () => {
    test('"Try this build" opens that example, against the default target', async () => {
        const user = userEvent.setup();
        openAt('/simulator');
        await user.clear(screen.getByLabelText('Name'));
        await user.type(screen.getByLabelText('Name'), 'My own build');
        await user.clear(screen.getByLabelText('Armour Class'));
        await user.type(screen.getByLabelText('Armour Class'), '22');
        expect(screen.getByLabelText('Armour Class')).toHaveValue(22);
        await user.click(screen.getByRole('link', { name: 'BG3 Simulator' }));

        await user.click(screen.getByRole('button', { name: 'Show Champion Fighter 4' }));
        await user.click(screen.getByRole('link', { name: 'Try this build' }));

        expect(heading()).toHaveTextContent('Damage per turn');
        expect(screen.getByLabelText('Name')).toHaveValue('Champion Fighter 4');
        expect(screen.getByLabelText('Armour Class')).toHaveValue(16);
        // The address drops the example, so a reload keeps later edits.
        await waitFor(() => expect(window.location.search).toBe(''));
        expect(window.location.pathname).toBe('/simulator');
    });

    test("the Guide's example opens the Thief Rogue against its AC", async () => {
        const user = userEvent.setup();
        openAt('/simulator');
        await user.clear(screen.getByLabelText('Name'));
        await user.type(screen.getByLabelText('Name'), 'My own build');
        await user.click(within(siteNav()).getByRole('link', { name: 'Guide' }));

        await user.click(screen.getByRole('link', { name: 'Open this example' }));

        expect(heading()).toHaveTextContent('Damage per turn');
        expect(screen.getByLabelText('Name')).toHaveValue('Thief Rogue 4');
        expect(screen.getByLabelText('Armour Class')).toHaveValue(13);
        await waitFor(() => expect(window.location.search).toBe(''));
    });

    test('an unknown example is ignored, and dropped from the address', async () => {
        openAt('/simulator?example=no-such-build');

        expect(screen.getByLabelText('Name')).toHaveValue('Thief Rogue 4');
        await waitFor(() => expect(window.location.search).toBe(''));
    });

    test('results are still there after a visit to another page', async () => {
        const user = userEvent.setup();
        openAt('/simulator');
        await user.click(screen.getByRole('button', { name: 'Run simulation' }));
        expect(await screen.findByText('12.34', { selector: '.headline-value' })).toBeVisible();

        await user.click(within(siteNav()).getByRole('link', { name: 'Donate' }));
        expect(screen.queryByRole('button', { name: 'Run simulation' })).not.toBeInTheDocument();
        await user.click(within(siteNav()).getByRole('link', { name: 'Simulator' }));

        expect(screen.getByText('12.34', { selector: '.headline-value' })).toBeVisible();
    });
});
