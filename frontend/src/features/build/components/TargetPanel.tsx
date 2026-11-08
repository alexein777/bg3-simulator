import { NumberStepper } from '../../../components/ui/NumberStepper';
import { Panel } from '../../../components/ui/Panel';
import { ToggleField } from '../../../components/ui/ToggleField';
import type { Scenario } from '../model';

const QUICK_AC = [12, 14, 16, 18, 20];

type TargetPanelProps = {
    scenario: Scenario;
    onChange: (scenario: Scenario) => void;
};

export function TargetPanel({ scenario, onChange }: TargetPanelProps) {
    return (
        <Panel title="Target">
            <NumberStepper
                id="target-ac"
                label="Armour Class"
                value={scenario.targetAc}
                min={1}
                max={40}
                onChange={(targetAc) => onChange({ ...scenario, targetAc })}
            />
            <div className="quick-picks" role="group" aria-label="Common AC values">
                {QUICK_AC.map((ac) => (
                    <button
                        key={ac}
                        type="button"
                        className={ac === scenario.targetAc ? 'chip-button selected' : 'chip-button'}
                        aria-pressed={ac === scenario.targetAc}
                        onClick={() => onChange({ ...scenario, targetAc: ac })}
                    >
                        AC {ac}
                    </button>
                ))}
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
