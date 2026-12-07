import { Panel } from '../../../components/ui/Panel';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { SelectField, type SelectOption } from '../../../components/ui/SelectField';
import type { Build, OffHand, WeaponSlot } from '../model';
import { NEW_EXTRA_DAMAGE, equipMainHand, equipOffHand, updateMainHand, updateOffHandWeapon } from '../model';
import { MAX_ENCHANTMENT } from '../rules';
import {
    WEAPONS,
    WEAPON_CATEGORY_LABELS,
    weaponById,
    weaponProperties,
    type Weapon,
} from '../weapons';
import { AddRowButton, ExtraDamageRows } from './BonusRows';
import type { BuildUpdater } from './types';

const ENCHANTMENTS = Array.from({ length: MAX_ENCHANTMENT + 1 }, (_, n) => ({
    value: String(n),
    label: `+${n}`,
}));

function weaponOptions(weapons: readonly Weapon[]): SelectOption[] {
    return weapons.map((w) => ({
        value: w.id,
        label: `${w.name} (${w.versatileDice ? `${w.dice}/${w.versatileDice}` : w.dice})`,
        group: WEAPON_CATEGORY_LABELS[w.category],
    }));
}

const MAIN_HAND_OPTIONS = weaponOptions(WEAPONS);
const OFF_HAND_OPTIONS: SelectOption[] = [
    { value: 'empty', label: 'Empty' },
    { value: 'shield', label: 'Shield' },
    ...weaponOptions(WEAPONS.filter((w) => !w.twoHanded)),
];

function offHandValue(offHand: OffHand): string {
    return offHand.kind === 'weapon' ? offHand.weapon.weaponId : offHand.kind;
}

type WeaponSlotEditorProps = {
    idPrefix: string;
    /** The hand, as its rows are named: "Main hand extra damage 1". */
    hand: 'Main hand' | 'Off hand';
    slot: WeaponSlot;
    onChange: (changes: Partial<WeaponSlot>) => void;
};

/** Enchantment and extra damage of an equipped weapon. */
function WeaponSlotDetails({ idPrefix, hand, slot, onChange }: WeaponSlotEditorProps) {
    const weapon = weaponById(slot.weaponId);
    const properties = weaponProperties(weapon);

    return (
        <div className="weapon-details">
            <p className="hint">
                {weapon.dice} {weapon.damageType}
                {properties ? ` · ${properties}` : ''}
            </p>
            <SegmentedControl
                name={`${idPrefix}-enchantment`}
                label="Enchantment"
                value={String(slot.enchantment)}
                options={ENCHANTMENTS}
                onChange={(value) => onChange({ enchantment: Number(value) })}
            />
            <ExtraDamageRows
                idPrefix={`${idPrefix}-extra`}
                label={`${hand} extra damage`}
                example="a fire coating"
                rows={slot.extraDamage}
                onChange={(extraDamage) => onChange({ extraDamage })}
            />
            <AddRowButton
                label="+ Extra damage on hit"
                rows={slot.extraDamage}
                onAdd={() => onChange({ extraDamage: [...slot.extraDamage, NEW_EXTRA_DAMAGE] })}
            />
        </div>
    );
}

type EquipmentPanelProps = {
    build: Build;
    update: BuildUpdater;
};

export function EquipmentPanel({ build, update }: EquipmentPanelProps) {
    const mainWeapon = weaponById(build.mainHand.weaponId);
    const { offHand } = build;

    return (
        <Panel title="Equipment" subtitle="Assumes you're proficient with your weapons">
            <div className="grid-2 equipment-grid">
                <div className="hand">
                    <SelectField
                        id="main-hand"
                        label="Main hand"
                        value={build.mainHand.weaponId}
                        options={MAIN_HAND_OPTIONS}
                        onChange={(weaponId) => update((b) => equipMainHand(b, weaponId))}
                    />
                    <WeaponSlotDetails
                        idPrefix="main-hand"
                        hand="Main hand"
                        slot={build.mainHand}
                        onChange={(changes) => update((b) => updateMainHand(b, changes))}
                    />
                </div>
                <div className="hand">
                    <SelectField
                        id="off-hand"
                        label="Off hand"
                        value={offHandValue(offHand)}
                        options={OFF_HAND_OPTIONS}
                        onChange={(choice) => update((b) => equipOffHand(b, choice))}
                        disabled={mainWeapon.twoHanded}
                        hint={
                            mainWeapon.twoHanded
                                ? `Your ${mainWeapon.name} needs both hands.`
                                : undefined
                        }
                    />
                    {offHand.kind === 'weapon' ? (
                        <WeaponSlotDetails
                            idPrefix="off-hand"
                            hand="Off hand"
                            slot={offHand.weapon}
                            onChange={(changes) => update((b) => updateOffHandWeapon(b, changes))}
                        />
                    ) : null}
                </div>
            </div>
        </Panel>
    );
}
