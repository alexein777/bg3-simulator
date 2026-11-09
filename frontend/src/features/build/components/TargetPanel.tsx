import type { DamageType } from '../../../api/types';
import { NumberStepper } from '../../../components/ui/NumberStepper';
import { Panel } from '../../../components/ui/Panel';
import { SelectField } from '../../../components/ui/SelectField';
import { ToggleField } from '../../../components/ui/ToggleField';
import {
    addDefense,
    nextUndefendedType,
    removeDefense,
    updateDefense,
    type Defense,
    type Scenario,
} from '../model';
import { MAX_TARGET_AC, MIN_TARGET_AC, TARGET_DAMAGE_TYPES } from '../rules';

const SCALE = [MIN_TARGET_AC, 10, 20, 30, MAX_TARGET_AC];

/** Left offset of a scale label, so it sits under that value on the slider. */
function scalePosition(ac: number): string {
    return `${((ac - MIN_TARGET_AC) / (MAX_TARGET_AC - MIN_TARGET_AC)) * 100}%`;
}

const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);

const DEFENSE_LABELS: Record<Defense, string> = {
    resistant: 'Resistant',
    vulnerable: 'Vulnerable',
    immune: 'Immune',
};

const DEFENSE_NOUNS: Record<Defense, string> = {
    resistant: 'resistance',
    vulnerable: 'vulnerability',
    immune: 'immunity',
};

const DEFENSE_OPTIONS = Object.entries(DEFENSE_LABELS).map(([value, label]) => ({ value, label }));

/** The target's resistances, vulnerabilities and immunities, one row per damage type. */
function DefenseList({ scenario, onChange }: TargetPanelProps) {
    const { defenses } = scenario;
    // Each row offers its own type and the types no other row has.
    const typeOptions = (own: DamageType) =>
        TARGET_DAMAGE_TYPES.filter(
            (type) => type === own || !defenses.some((d) => d.damageType === type),
        ).map((type) => ({ value: type, label: capitalize(type) }));

    return (
        <div className="defenses">
            <h3 className="section-title">Resistances</h3>
            {defenses.length === 0 ? (
                <p className="hint">Takes every damage type in full.</p>
            ) : null}
            {defenses.map((row, index) => (
                // Keyed by position, so changing a row's type keeps focus on it.
                <div className="defense-row" key={index}>
                    <SelectField
                        id={`defense-${index}-type`}
                        label="Damage type"
                        value={row.damageType}
                        options={typeOptions(row.damageType)}
                        onChange={(damageType) =>
                            onChange(updateDefense(scenario, index, { damageType: damageType as DamageType }))
                        }
                    />
                    <SelectField
                        id={`defense-${index}-defense`}
                        label="Takes"
                        value={row.defense}
                        options={DEFENSE_OPTIONS}
                        onChange={(defense) =>
                            onChange(updateDefense(scenario, index, { defense: defense as Defense }))
                        }
                    />
                    <button
                        type="button"
                        className="icon-button danger"
                        aria-label={`Remove the ${row.damageType} ${DEFENSE_NOUNS[row.defense]}`}
                        onClick={() => onChange(removeDefense(scenario, index))}
                    >
                        ✕
                    </button>
                </div>
            ))}
            {nextUndefendedType(defenses) !== null ? (
                <button type="button" className="link-button" onClick={() => onChange(addDefense(scenario))}>
                    + Resistance, vulnerability or immunity
                </button>
            ) : null}
            {defenses.length > 0 ? (
                <p className="hint">
                    Resistant takes half (rounded down), vulnerable double, immune none. Each
                    damage type is totalled per hit first.
                </p>
            ) : null}
        </div>
    );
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
            <DefenseList scenario={scenario} onChange={onChange} />
        </Panel>
    );
}
