import type { DamageType } from '../../../api/types';
import { NumberStepper } from '../../../components/ui/NumberStepper';
import { Panel } from '../../../components/ui/Panel';
import { SelectField } from '../../../components/ui/SelectField';
import { ToggleField } from '../../../components/ui/ToggleField';
import { ABILITY_SHORT_NAMES } from '../compile';
import {
    addDefense,
    nextUndefendedType,
    removeDefense,
    updateDefense,
    updateTargetSave,
    type Defense,
    type Scenario,
} from '../model';
import {
    ABILITIES,
    MAX_SAVE_BONUS,
    MAX_TARGET_AC,
    MIN_SAVE_BONUS,
    MIN_TARGET_AC,
    TARGET_DAMAGE_TYPES,
} from '../rules';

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
            {defenses.length === 0 ? <p className="hint">None yet.</p> : null}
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
                <button type="button" className="add-attack add-defense" onClick={() => onChange(addDefense(scenario))}>
                    + Add damage type <small>Resistant, vulnerable or immune</small>
                </button>
            ) : null}
            {defenses.length > 0 ? (
                <p className="hint">
                    Resistant: half damage, rounded down. Vulnerable: double damage. Immune: no
                    damage. Each damage type is totalled per hit first.
                </p>
            ) : null}
        </div>
    );
}

/** The target's six saving throw bonuses. */
function SaveBonusList({ scenario, onChange }: TargetPanelProps) {
    return (
        <div className="target-saves">
            <h3 className="section-title">Saving throws</h3>
            <div className="save-grid">
                {ABILITIES.map((ability) => (
                    <NumberStepper
                        key={ability}
                        id={`target-save-${ability}`}
                        label={`${ABILITY_SHORT_NAMES[ability]} save`}
                        value={scenario.saves[ability]}
                        min={MIN_SAVE_BONUS}
                        max={MAX_SAVE_BONUS}
                        onChange={(bonus) => onChange(updateTargetSave(scenario, ability, bonus))}
                    />
                ))}
            </div>
            <p className="hint">
                What the target adds to its d20 against your spells: ability modifier,
                proficiency and anything else, as one number. Meeting your DC is a success.
            </p>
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
            <ToggleField
                id="target-hurt"
                label="The target is already hurt"
                description="Toll the Dead rolls d12s; against a target at full health, d8s."
                checked={scenario.targetHurt}
                onChange={(targetHurt) => onChange({ ...scenario, targetHurt })}
            />
            <DefenseList scenario={scenario} onChange={onChange} />
            <SaveBonusList scenario={scenario} onChange={onChange} />
        </Panel>
    );
}
