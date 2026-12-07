import { NumberStepper } from '../../../components/ui/NumberStepper';
import { Panel } from '../../../components/ui/Panel';
import { SelectField } from '../../../components/ui/SelectField';
import { updateSpellBonuses, updateWeaponBonuses, type Build } from '../model';
import { ATTACK_ROLL_DICE, MAX_GEAR_BONUS, type AttackRollDie } from '../rules';
import { ExtraDamageList } from './ExtraDamageList';
import type { BuildUpdater } from './types';

const ATTACK_DIE_OPTIONS = ATTACK_ROLL_DICE.map((die) => ({ value: die, label: die === 'none' ? 'None' : die }));

type BonusesPanelProps = {
    build: Build;
    update: BuildUpdater;
};

/** What gear and effects add to every weapon attack, and to every spell (S12). */
export function BonusesPanel({ build, update }: BonusesPanelProps) {
    const { weapons, spells } = build.bonuses;

    return (
        <Panel title="Other bonuses" subtitle="From gear and effects, such as a ring or Arcane Acuity">
            <p className="hint">
                Add only what the build doesn't set elsewhere: enchantment and a weapon's own extra damage are
                under Equipment, and Bless, Hex and Hunter's Mark under Turn.
            </p>

            <h3 className="section-title">Weapon attacks</h3>
            <div className="bonus-group">
                <div className="grid-2">
                    <NumberStepper
                        id="weapon-attack-bonus"
                        label="Attack roll bonus"
                        value={weapons.attackRoll}
                        min={0}
                        max={MAX_GEAR_BONUS}
                        onChange={(attackRoll) => update((b) => updateWeaponBonuses(b, { attackRoll }))}
                    />
                    <SelectField
                        id="weapon-attack-die"
                        label="Attack roll die"
                        value={weapons.attackDie}
                        options={ATTACK_DIE_OPTIONS}
                        onChange={(die) => update((b) => updateWeaponBonuses(b, { attackDie: die as AttackRollDie }))}
                    />
                </div>
                <ExtraDamageList
                    idPrefix="weapon-bonus"
                    label="Extra weapon damage"
                    addLabel="+ Extra damage on a weapon hit"
                    items={weapons.extraDamage}
                    onChange={(extraDamage) => update((b) => updateWeaponBonuses(b, { extraDamage }))}
                />
            </div>

            <h3 className="section-title">Spells</h3>
            <div className="bonus-group">
                <div className="grid-2">
                    <NumberStepper
                        id="spell-attack-bonus"
                        label="Spell attack roll bonus"
                        value={spells.attackRoll}
                        min={0}
                        max={MAX_GEAR_BONUS}
                        onChange={(attackRoll) => update((b) => updateSpellBonuses(b, { attackRoll }))}
                    />
                    <SelectField
                        id="spell-attack-die"
                        label="Spell attack roll die"
                        value={spells.attackDie}
                        options={ATTACK_DIE_OPTIONS}
                        onChange={(die) => update((b) => updateSpellBonuses(b, { attackDie: die as AttackRollDie }))}
                    />
                    <NumberStepper
                        id="spell-save-dc-bonus"
                        label="Spell save DC bonus"
                        value={spells.saveDc}
                        min={0}
                        max={MAX_GEAR_BONUS}
                        onChange={(saveDc) => update((b) => updateSpellBonuses(b, { saveDc }))}
                    />
                </div>
                <ExtraDamageList
                    idPrefix="spell-bonus"
                    label="Extra spell damage"
                    addLabel="+ Extra damage on a spell hit"
                    items={spells.extraDamage}
                    onChange={(extraDamage) => update((b) => updateSpellBonuses(b, { extraDamage }))}
                />
                <p className="hint">
                    Arcane Acuity gives +1 to spell attack rolls and the spell save DC for each turn it has left, up
                    to +10. Extra spell damage is added to each spell attack roll that hits (each Eldritch Blast
                    beam), not to spells the target saves against.
                </p>
            </div>
        </Panel>
    );
}
