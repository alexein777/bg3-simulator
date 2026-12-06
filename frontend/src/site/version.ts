// Which build of the site this is, injected by Vite at build time
// (vite.config.ts): the footer and the downloaded report show it.

export type BuildInfo = {
    /** The app's version, from package.json. */
    version: string;
    /** The short git commit, or null when the build wasn't told (GIT_COMMIT). */
    commit: string | null;
    /** The build date, YYYY-MM-DD (UTC). */
    date: string;
};

export const BUILD: BuildInfo = {
    version: __APP_VERSION__,
    commit: __APP_COMMIT__,
    date: __BUILD_DATE__,
};

/** "Version 0.1.0 · a1b2c3d · built 2026-12-06", without the commit when it's unknown. */
export function versionText({ version, commit, date }: BuildInfo): string {
    return [`Version ${version}`, commit, `built ${date}`].filter((part) => part !== null).join(' · ');
}
