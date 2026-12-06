import { describe, expect, test } from 'vitest';

import packageJson from '../../package.json';
import { BUILD, versionText } from './version';

describe('the version', () => {
    test('is the package version, with the build date', () => {
        expect(BUILD.version).toBe(packageJson.version);
        expect(BUILD.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    test('names the commit when the build knows it', () => {
        expect(versionText({ version: '0.1.0', commit: 'a1b2c3d', date: '2026-12-06' })).toBe(
            'Version 0.1.0 · a1b2c3d · built 2026-12-06',
        );
        expect(versionText({ version: '0.1.0', commit: null, date: '2026-12-06' })).toBe(
            'Version 0.1.0 · built 2026-12-06',
        );
    });
});
