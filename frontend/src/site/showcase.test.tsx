import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import { DEFAULT_SCENARIO } from '../features/build/model';
import { PRESETS } from '../features/build/presets';
import { SHOWCASE, SHOWCASE_SLIDES, exampleHref } from './showcase';

describe('the showcase', () => {
    // The stored runs are each preset's request fixture (compile.test.ts), and
    // tests/api/test_showcase.py reruns them against the engine.
    test('has a slide for every example build, in the presets order', () => {
        expect(SHOWCASE.map((example) => example.preset.id)).toEqual(PRESETS.map((preset) => preset.id));
    });

    test('each result is against the default target, so "Try this build" reproduces it', () => {
        for (const example of SHOWCASE) {
            expect(example.targetAc).toBe(DEFAULT_SCENARIO.targetAc);
            expect(example.chart.find((point) => point.ac === example.targetAc)?.value).toBe(example.meanDamage);
        }
    });

    test('a slide names the build, its average to 2 decimals, and links to it', () => {
        render(<>{SHOWCASE_SLIDES[0].content}</>);
        const rogue = SHOWCASE[0];

        expect(screen.getByRole('heading', { name: 'Thief Rogue 4' })).toBeInTheDocument();
        expect(screen.getByText(rogue.meanDamage.toFixed(2)).closest('p')).toHaveTextContent(
            `${rogue.meanDamage.toFixed(2)} average damage per turn against AC 16`,
        );
        expect(screen.getByRole('link', { name: 'Try this build' })).toHaveAttribute(
            'href',
            '/simulator?example=thief-rogue-4',
        );
    });

    test('example links escape the preset id', () => {
        expect(exampleHref('a b&c')).toBe('/simulator?example=a%20b%26c');
    });
});
