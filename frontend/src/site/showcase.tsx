// The Welcome page's carousel: each example build with its real result.
// The numbers come from scripts/showcase.py (the engine, via the API), and
// tests/api/test_showcase.py reruns them; nothing here is made up.
import { CHART_STATS, chartGeometry, type PlotPoint } from '../features/build/acChart';
import { ChartSvg } from '../features/build/components/ChartSvg';
import { PRESETS, type Preset } from '../features/build/presets';
import type { Slide } from './Carousel';
import { Link } from './router';
import data from './showcase.json';

export type ShowcaseExample = {
    preset: Preset;
    targetAc: number;
    meanDamage: number;
    chart: PlotPoint[];
};

/** The address that opens the simulator with a preset's build. */
export function exampleHref(presetId: string): string {
    return `/simulator?example=${encodeURIComponent(presetId)}`;
}

function presetById(id: string): Preset {
    const preset = PRESETS.find((candidate) => candidate.id === id);
    if (preset === undefined) {
        throw new Error(`showcase.json names an unknown example build: ${id}`);
    }
    return preset;
}

export const SHOWCASE: readonly ShowcaseExample[] = data.examples.map((example) => ({
    preset: presetById(example.id),
    targetAc: example.target_ac,
    meanDamage: example.mean_damage,
    chart: example.chart.map((point) => ({ ac: point.ac, value: point.mean_damage })),
}));

const MINI_CHART = { width: 360, height: 190 };

function ShowcaseCard({ example }: { example: ShowcaseExample }) {
    const { preset, targetAc, meanDamage, chart } = example;
    return (
        <article className="showcase">
            <div className="showcase-text">
                <p className="eyebrow">Example build</p>
                <h3>{preset.label}</h3>
                <p className="showcase-description">{preset.description}</p>
                <p className="showcase-result">
                    <strong>{meanDamage.toFixed(2)}</strong> average damage per turn against AC {targetAc}
                </p>
                <Link className="button-primary" to={exampleHref(preset.id)}>
                    Try this build
                </Link>
            </div>
            <figure className="showcase-chart">
                <ChartSvg
                    className="chart-svg"
                    geometry={chartGeometry([chart], MINI_CHART)}
                    size={MINI_CHART}
                    stat={CHART_STATS.mean}
                    series={chart}
                    other={[]}
                    targetAc={targetAc}
                    gradientId={`showcase-${preset.id}`}
                />
                <figcaption>Damage per turn as the target's AC rises</figcaption>
            </figure>
        </article>
    );
}

export const SHOWCASE_SLIDES: readonly Slide[] = SHOWCASE.map((example) => ({
    id: example.preset.id,
    label: example.preset.label,
    content: <ShowcaseCard example={example} />,
}));
