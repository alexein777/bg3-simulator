import type { DamageType } from '../../../api/types';
import { Panel } from '../../../components/ui/Panel';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { SelectField, type SelectOption } from '../../../components/ui/SelectField';
import type { Build, ExtraDamage, OffHand, WeaponSlot } from '../model';
import { equipMainHand, equipOffHand, updateMainHand, updateOffHandWeapon } from '../model';
import {
    WEAPONS,
    WEAPON_CATEGORY_LABELS,
    weaponById,
    weaponProperties,
    type Weapon,
} from '../weapons';
import type { BuildUpdater } from './types';

const ENCHANTMENTS = [0, 1, 2, 3].map((n) => ({ value: String(n), label: `+${n}` }));
const EXTRA_DICE = ['1d4', '1d6', '1d8', '1d10', '1d12', '2d6'].map((dice) => ({
    value: dice,
    label: dice,
}));
const EXTRA_DAMAGE_TYPES: DamageType[] = [
    'fire',
    'cold',
    'lightning',
    'thunder',
    'poison',
    'acid',
    'force',
    'necrotic',
    'radiant',
    'psychic',
    'slashing',
    'piercing',
    'bludgeoning',
];
const DAMAGE_TYPE_OPTIONS = EXTRA_DAMAGE_TYPES.map((type) => ({
    value: type,
    label: type[0].toUpperCase() + type.slice(1),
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
    slot: WeaponSlot;
    onChange: (changes: Partial<WeaponSlot>) => void;
};

/** Enchantment and extra damage of an equipped weapon. */
function WeaponSlotDetails({ idPrefix, slot, onChange }: WeaponSlotEditorProps) {
    const weapon = weaponById(slot.weaponId);
    const setExtra = (extraDamage: ExtraDamage[]) => onChange({ extraDamage });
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
            {slot.extraDamage.map((extra, index) => (
                <div className="extra-damage-row" key={index}>
                    <SelectField
                        id={`${idPrefix}-extra-${index}-dice`}
                        label="Extra damage"
                        value={extra.dice}
                        options={EXTRA_DICE}
                        onChange={(dice) =>
                            setExtra(
                                slot.extraDamage.map((e, i) => (i === index ? { ...e, dice } : e)),
                            )
                        }
                    />
                    <SelectField
                        id={`${idPrefix}-extra-${index}-type`}
                        label="Type"
                        value={extra.damageType}
                        options={DAMAGE_TYPE_OPTIONS}
                        onChange={(damageType) =>
                            setExtra(
                                slot.extraDamage.map((e, i) =>
                                    i === index ? { ...e, damageType: damageType as DamageType } : e,
                                ),
                            )
                        }
                    />
                    <button
                        type="button"
                        className="icon-button danger"
                        aria-label={`Remove extra damage ${index + 1}`}
                        onClick={() => setExtra(slot.extraDamage.filter((_, i) => i !== index))}
                    >
                        ✕
                    </button>
                </div>
            ))}
            <button
                type="button"
                className="link-button"
                onClick={() => setExtra([...slot.extraDamage, { dice: '1d4', damageType: 'fire' }])}
            >
                + Extra damage on hit
            </button>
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
                            slot={offHand.weapon}
                            onChange={(changes) => update((b) => updateOffHandWeapon(b, changes))}
                        />
                    ) : null}
                </div>
            </div>
        </Panel>
    );
}
