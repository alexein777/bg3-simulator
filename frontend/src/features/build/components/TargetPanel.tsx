import { NumberStepper } from '../../../components/ui/NumberStepper';
import { Panel } from '../../../components/ui/Panel';
import { ToggleField } from '../../../components/ui/ToggleField';
import type { Scenario } from '../model';
import { MAX_TARGET_AC, MIN_TARGET_AC } from '../rules';

const SCALE = [MIN_TARGET_AC, 10, 20, 30, MAX_TARGET_AC];

/** Left offset of a scale label, so it sits under that value on the slider. */
function scalePosition(ac: number): string {
    return `${((ac - MIN_TARGET_AC) / (MAX_TARGET_AC - MIN_TARGET_AC)) * 100}%`;
}

type TargetPanelProps = {
    scenario: Scenario;
    onChange: (scenario: Scenario) => void;
};

export function TargetPanel({ scenario, onChange }: TargetPanelProps) {
    const setAc = (targetAc: number) => onChange({ ...scenario, targetAc });
    return (
        <Panel title="Target">
            <NumberStepper
                id="target-ac"
                label="Armour Class"
                value={scenario.targetAc}
                min={MIN_TARGET_AC}
                max={MAX_TARGET_AC}
                onChange={setAc}
            />
            <div className="slider">
                <input
                    type="range"
                    aria-label="Armour Class slider"
                    min={MIN_TARGET_AC}
                    max={MAX_TARGET_AC}
                    step={1}
                    value={scenario.targetAc}
                    onChange={(event) => setAc(Number(event.target.value))}
                />
                <div className="slider-scale" aria-hidden="true">
                    {SCALE.map((ac) => (
                        <span key={ac} style={{ left: scalePosition(ac) }}>
                            {ac}
                        </span>
                    ))}
                </div>
            </div>
            <ToggleField
                id="ally-next-to-target"
                label="An ally is next to the target"
                description="Lets Sneak Attack trigger without advantage."
                checked={scenario.allyNextToTarget}
                onChange={(allyNextToTarget) => onChange({ ...scenario, allyNextToTarget })}
            />
        </Panel>
    );
}
