import react from '@vitejs/plugin-react';
import { loadEnv, type HtmlTagDescriptor, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

import packageJson from './package.json';
import { SITE, SITE_DESCRIPTION, SITE_TAGLINE } from './src/site/config';

/** The link-preview picture, in public/ (rendered by art/render.mjs). */
export const SOCIAL_IMAGE = {
    path: '/social.png',
    width: 1200,
    height: 630,
    alt: "Average damage per turn falling as the target's armour class rises, for two builds",
};

/** GIT_COMMIT, when the build is given one: Docker builds have no .git to ask. */
function commitFrom(value: string | undefined): string | null {
    if (value === undefined || value === '') {
        return null;
    }
    if (!/^[0-9a-f]{7,40}$/.test(value)) {
        throw new Error(`GIT_COMMIT must be a git commit hash, not "${value}"`);
    }
    return value.slice(0, 7);
}

/**
 * SITE_URL, the site's public address (link previews need absolute URLs): a
 * scheme and host, and an optional port, e.g. https://example.org.
 */
function siteUrlFrom(value: string | undefined): string | null {
    if (value === undefined || value === '') {
        return null;
    }
    const origin = /^(https?:\/\/[a-z0-9.-]+(?::\d+)?)\/?$/i.exec(value);
    if (origin === null) {
        throw new Error(`SITE_URL must be an address such as https://example.org, with no path, not "${value}"`);
    }
    return origin[1].toLowerCase();
}

/** Vite writes tag text as is, and attributes with JSON quoting: escape both. */
function escapeHtml(text: string): string {
    return text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function meta(key: 'name' | 'property', id: string, content: string): HtmlTagDescriptor {
    return { tag: 'meta', attrs: { [key]: id, content: escapeHtml(content) }, injectTo: 'head' };
}

/**
 * The page title, description, and the tags that make a shared link show a
 * preview. The picture and the page's address need an absolute URL, so they're
 * written only when the site's address is known.
 */
export function linkPreviewTags(siteUrl: string | null): HtmlTagDescriptor[] {
    const title = `${SITE_TAGLINE} · ${SITE.name}`;
    const tags: HtmlTagDescriptor[] = [
        { tag: 'title', children: escapeHtml(title), injectTo: 'head' },
        meta('name', 'description', SITE_DESCRIPTION),
        meta('property', 'og:type', 'website'),
        meta('property', 'og:site_name', SITE.name),
        meta('property', 'og:title', title),
        meta('property', 'og:description', SITE_DESCRIPTION),
    ];
    if (siteUrl === null) {
        return [...tags, meta('name', 'twitter:card', 'summary')];
    }
    return [
        ...tags,
        meta('property', 'og:url', `${siteUrl}/`),
        meta('property', 'og:image', `${siteUrl}${SOCIAL_IMAGE.path}`),
        meta('property', 'og:image:width', String(SOCIAL_IMAGE.width)),
        meta('property', 'og:image:height', String(SOCIAL_IMAGE.height)),
        meta('property', 'og:image:alt', SOCIAL_IMAGE.alt),
        meta('name', 'twitter:card', 'summary_large_image'),
    ];
}

function linkPreviews(siteUrl: string | null): Plugin {
    return { name: 'link-previews', transformIndexHtml: () => linkPreviewTags(siteUrl) };
}

export default defineConfig(({ mode }) => {
    // Only these two, from the environment or a .env file.
    const env = loadEnv(mode, '.', ['GIT_COMMIT', 'SITE_URL']);
    return {
        plugins: [react(), linkPreviews(siteUrlFrom(env.SITE_URL))],
        // The footer and the report show which build this is (site/version.ts).
        define: {
            __APP_VERSION__: JSON.stringify(packageJson.version),
            __APP_COMMIT__: JSON.stringify(commitFrom(env.GIT_COMMIT)),
            __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
        },
        // The report renderer is loaded on the first download. Pre-bundle its
        // react-dom/server, or the dev server finds it then and reloads the page,
        // losing the results on screen.
        optimizeDeps: {
            include: ['react-dom/server'],
        },
        server: {
            host: true,
            port: 5173,
        },
        preview: {
            host: true,
            port: 4173,
        },
        test: {
            environment: 'jsdom',
            setupFiles: './src/test/setup.ts',
            globals: true,
            css: true,
            // Full-page UI tests take a few seconds each on a loaded machine.
            testTimeout: 20_000,
        },
    };
});
