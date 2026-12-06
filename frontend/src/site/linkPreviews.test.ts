// @vitest-environment node
// The built page (vite.config.ts): its title, description and link-preview
// tags, and the build facts it carries. Each test runs a real production build
// in memory. The files in public/ are checked by tests/site/test_public_files.py.
import { build, type Rollup } from 'vite';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { SITE, SITE_DESCRIPTION, SITE_TAGLINE } from './config';

async function buildSite(): Promise<{ page: string; code: string }> {
    const result = await build({ configFile: 'vite.config.ts', logLevel: 'silent', build: { write: false } });
    const outputs = (Array.isArray(result) ? result : [result]) as Rollup.RollupOutput[];
    const files = outputs.flatMap((output) => output.output);
    const page = files.find((file) => file.fileName === 'index.html');
    if (page?.type !== 'asset') {
        throw new Error('the build wrote no index.html');
    }
    const code = files.flatMap((file) => (file.type === 'chunk' ? [file.code] : [])).join('\n');
    return { page: String(page.source), code };
}

/** The content of `<meta name|property="key">`, or null when the page has none. */
function meta(page: string, key: string): string | null {
    const tag = new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)">`).exec(page);
    return tag === null ? null : tag[1];
}

afterEach(() => {
    vi.unstubAllEnvs();
});

const TITLE = `${SITE_TAGLINE} · ${SITE.name}`;

describe('the built page', () => {
    test('without the site address: title, description and a text-only preview', async () => {
        vi.stubEnv('SITE_URL', '');
        vi.stubEnv('GIT_COMMIT', '');
        const { page } = await buildSite();

        expect(page).toContain(`<title>${TITLE}</title>`);
        expect(meta(page, 'description')).toBe(SITE_DESCRIPTION);
        expect(meta(page, 'og:title')).toBe(TITLE);
        expect(meta(page, 'og:site_name')).toBe(SITE.name);
        expect(meta(page, 'og:description')).toBe(SITE_DESCRIPTION);
        expect(meta(page, 'twitter:card')).toBe('summary');
        // Absolute addresses only: none until the site's address is set.
        expect(meta(page, 'og:url')).toBeNull();
        expect(meta(page, 'og:image')).toBeNull();
        expect(page).toContain('<link rel="icon" href="/favicon.svg" type="image/svg+xml" />');
        expect(page).toContain('<link rel="apple-touch-icon" href="/apple-touch-icon.png" />');
    });

    test('with the site address: the picture and the page address, absolute', async () => {
        vi.stubEnv('SITE_URL', 'https://Example.org/');
        vi.stubEnv('GIT_COMMIT', 'a1b2c3d4e5f6');
        const { page, code } = await buildSite();

        expect(meta(page, 'og:url')).toBe('https://example.org/');
        expect(meta(page, 'og:image')).toBe('https://example.org/social.png');
        expect([meta(page, 'og:image:width'), meta(page, 'og:image:height')]).toEqual(['1200', '630']);
        expect(meta(page, 'og:image:alt')).toMatch(/armour class/);
        expect(meta(page, 'twitter:card')).toBe('summary_large_image');
        // The footer's version names the commit, shortened.
        expect(code).toContain('"a1b2c3d"');
    }, 60_000);

    test.each([
        ['SITE_URL', 'example.org', /SITE_URL must be an address such as https:\/\/example.org/],
        ['SITE_URL', 'https://example.org/tools', /with no path/],
        ['GIT_COMMIT', 'main', /GIT_COMMIT must be a git commit hash/],
    ])('a bad %s (%s) stops the build', async (name, value, message) => {
        vi.stubEnv(name, value);

        await expect(buildSite()).rejects.toThrow(message);
    });
});
