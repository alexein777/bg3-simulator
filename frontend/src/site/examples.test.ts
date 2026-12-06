import { describe, expect, test } from 'vitest';

import { THIEF_ROGUE } from '../features/build/presets';
import { exampleFromParams, exampleHref } from './examples';

const parse = (query: string) => exampleFromParams(new URLSearchParams(query));

describe('example links', () => {
    test('name the preset, and the target AC when given, escaped', () => {
        expect(exampleHref('thief-rogue-4')).toBe('/simulator?example=thief-rogue-4');
        expect(exampleHref('thief-rogue-4', 13)).toBe('/simulator?example=thief-rogue-4&ac=13');
        expect(exampleHref('a b&c')).toBe('/simulator?example=a+b%26c');
    });

    test('round-trip to the preset and AC', () => {
        expect(parse(exampleHref('thief-rogue-4', 13).split('?')[1])).toEqual({ preset: THIEF_ROGUE, targetAc: 13 });
        expect(parse('example=thief-rogue-4')).toEqual({ preset: THIEF_ROGUE, targetAc: null });
    });

    test('an unknown or missing preset opens nothing', () => {
        expect(parse('example=no-such-build&ac=13')).toBeNull();
        expect(parse('ac=13')).toBeNull();
    });

    test.each(['0', '37', '13.5', 'x', ''])('an AC of %j is ignored, and the default target applies', (ac) => {
        expect(parse(`example=thief-rogue-4&ac=${ac}`)).toEqual({ preset: THIEF_ROGUE, targetAc: null });
    });

    test('the simulator range ends are valid', () => {
        expect(parse('example=thief-rogue-4&ac=1')?.targetAc).toBe(1);
        expect(parse('example=thief-rogue-4&ac=36')?.targetAc).toBe(36);
    });
});
