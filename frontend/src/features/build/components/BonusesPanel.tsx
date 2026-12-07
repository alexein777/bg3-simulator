import { Panel } from '../../../components/ui/Panel';
import {
    NEW_ATTACK_ROLL_BONUS,
    NEW_EXTRA_DAMAGE,
    NEW_SAVE_DC_BONUS,
    updateSpellBonuses,
    updateWeaponBonuses,
    type Build,
} from '../model';
import { AddRowButton, AttackRollBonusRows, ExtraDamageRows, SaveDcBonusRows } from './BonusRows';
import type { BuildUpdater } from './types';

type BonusesPanelProps = {
    build: Build;
    update: BuildUpdater;
};

/** What gear and effects add to every weapon attack, and to every spell (S12). */
export function BonusesPanel({ build, update }: BonusesPanelProps) {
    const { weapons, spells } = build.bonuses;
    const setWeapons = (changes: Parameters<typeof updateWeaponBonuses>[1]) =>
        update((b) => updateWeaponBonuses(b, changes));
    const setSpells = (changes: Parameters<typeof updateSpellBonuses>[1]) =>
        update((b) => updateSpellBonuses(b, changes));

    return (
        <Panel title="Other bonuses" subtitle="From gear and effects, such as a ring or Arcane Acuity">
            <p className="hint">
                Add only what the build doesn't set elsewhere: enchantment and a weapon's own extra damage are
                under Equipment, and Bless, Hex and Hunter's Mark under Turn. Each bonus is dice plus a flat
                amount, such as 2d6 + 3; set the dice to 0 for a flat amount only.
            </p>

            <h3 className="section-title">Weapon attacks</h3>
            <div className="bonus-group">
                <AttackRollBonusRows
                    idPrefix="weapon-to-hit"
                    label="Weapon attack roll bonus"
                    example="my gloves"
                    rows={weapons.toHit}
                    onChange={(toHit) => setWeapons({ toHit })}
                />
                <ExtraDamageRows
                    idPrefix="weapon-damage"
                    label="Extra weapon damage"
                    example="my ring"
                    rows={weapons.extraDamage}
                    onChange={(extraDamage) => setWeapons({ extraDamage })}
                />
                <div className="bonus-adds">
                    <AddRowButton
                        label="+ Attack roll bonus"
                        rows={weapons.toHit}
                        onAdd={() => setWeapons({ toHit: [...weapons.toHit, NEW_ATTACK_ROLL_BONUS] })}
                    />
                    <AddRowButton
                        label="+ Extra damage on a weapon hit"
                        rows={weapons.extraDamage}
                        onAdd={() => setWeapons({ extraDamage: [...weapons.extraDamage, NEW_EXTRA_DAMAGE] })}
                    />
                </div>
            </div>

            <h3 className="section-title">Spells</h3>
            <div className="bonus-group">
                <AttackRollBonusRows
                    idPrefix="spell-to-hit"
                    label="Spell attack roll bonus"
                    example="Arcane Acuity"
                    rows={spells.toHit}
                    onChange={(toHit) => setSpells({ toHit })}
                />
                <SaveDcBonusRows
                    idPrefix="spell-save-dc"
                    label="Spell save DC bonus"
                    example="Arcane Acuity"
                    rows={spells.saveDc}
                    onChange={(saveDc) => setSpells({ saveDc })}
                />
                <ExtraDamageRows
                    idPrefix="spell-damage"
                    label="Extra spell damage"
                    example="my staff"
                    rows={spells.extraDamage}
                    onChange={(extraDamage) => setSpells({ extraDamage })}
                />
                <div className="bonus-adds">
                    <AddRowButton
                        label="+ Spell attack roll bonus"
                        rows={spells.toHit}
                        onAdd={() => setSpells({ toHit: [...spells.toHit, NEW_ATTACK_ROLL_BONUS] })}
                    />
                    <AddRowButton
                        label="+ Spell save DC bonus"
                        rows={spells.saveDc}
                        onAdd={() => setSpells({ saveDc: [...spells.saveDc, NEW_SAVE_DC_BONUS] })}
                    />
                    <AddRowButton
                        label="+ Extra damage on a spell hit"
                        rows={spells.extraDamage}
                        onAdd={() => setSpells({ extraDamage: [...spells.extraDamage, NEW_EXTRA_DAMAGE] })}
                    />
                </div>
                <p className="hint">
                    Arcane Acuity gives +1 to spell attack rolls and the spell save DC for each turn it has left, up
                    to +10. Extra spell damage is added to each spell attack roll that hits (each Eldritch Blast
                    beam), not to spells the target saves against.
                </p>
            </div>
        </Panel>
    );
}
