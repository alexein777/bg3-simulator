// Links that open the simulator with an example build: the Welcome page's
// carousel and the Guide use them. `/simulator?example=<preset id>`, with an
// optional `&ac=<target AC>`; anything else about the target is the default.
import { PRESETS, type Preset } from '../features/build/presets';
import { MAX_TARGET_AC, MIN_TARGET_AC } from '../features/build/rules';

export type ExampleLink = { preset: Preset; targetAc: number | null };

/** The address that opens the simulator with a preset's build, against `targetAc` if given. */
export function exampleHref(presetId: string, targetAc?: number): string {
    const params = new URLSearchParams({ example: presetId });
    if (targetAc !== undefined) {
        params.set('ac', String(targetAc));
    }
    return `/simulator?${params.toString()}`;
}

/**
 * The example an address asks for, or null if it names no known preset. An AC
 * that isn't a whole number in the simulator's range is ignored (the default
 * target's AC applies), so a mistyped link still opens the build.
 */
export function exampleFromParams(params: URLSearchParams): ExampleLink | null {
    const preset = PRESETS.find((candidate) => candidate.id === params.get('example'));
    if (preset === undefined) {
        return null;
    }
    const ac = Number(params.get('ac') ?? Number.NaN);
    const valid = Number.isInteger(ac) && ac >= MIN_TARGET_AC && ac <= MAX_TARGET_AC;
    return { preset, targetAc: valid ? ac : null };
}
