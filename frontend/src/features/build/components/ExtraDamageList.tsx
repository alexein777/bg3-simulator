import type { DamageType } from '../../../api/types';
import { SelectField, type SelectOption } from '../../../components/ui/SelectField';
import type { ExtraDamage } from '../model';
import { EXTRA_DAMAGE_DICE, EXTRA_DAMAGE_FLAT, EXTRA_DAMAGE_TYPES } from '../rules';

const AMOUNT_OPTIONS: SelectOption[] = [
    ...EXTRA_DAMAGE_DICE.map((dice) => ({ value: dice, label: dice, group: 'Dice' })),
    ...EXTRA_DAMAGE_FLAT.map((amount) => ({ value: amount, label: amount, group: 'Flat' })),
];
const DAMAGE_TYPE_OPTIONS: SelectOption[] = EXTRA_DAMAGE_TYPES.map((type) => ({
    value: type,
    label: type[0].toUpperCase() + type.slice(1),
}));

type ExtraDamageListProps = {
    idPrefix: string;
    /** Each row's label, e.g. "Extra damage"; also names its remove button. */
    label: string;
    addLabel: string;
    items: ExtraDamage[];
    onChange: (items: ExtraDamage[]) => void;
};

/** Rows of extra damage on a hit, each dice or a flat amount of one type. */
export function ExtraDamageList({ idPrefix, label, addLabel, items, onChange }: ExtraDamageListProps) {
    const change = (index: number, changes: Partial<ExtraDamage>) =>
        onChange(items.map((item, i) => (i === index ? { ...item, ...changes } : item)));

    return (
        <>
            {items.map((extra, index) => (
                <div className="extra-damage-row" key={index}>
                    <SelectField
                        id={`${idPrefix}-extra-${index}-amount`}
                        label={label}
                        value={extra.amount}
                        options={AMOUNT_OPTIONS}
                        onChange={(amount) => change(index, { amount })}
                    />
                    <SelectField
                        id={`${idPrefix}-extra-${index}-type`}
                        label="Type"
                        value={extra.damageType}
                        options={DAMAGE_TYPE_OPTIONS}
                        onChange={(damageType) => change(index, { damageType: damageType as DamageType })}
                    />
                    <button
                        type="button"
                        className="icon-button danger"
                        aria-label={`Remove ${label.toLowerCase()} ${index + 1}`}
                        onClick={() => onChange(items.filter((_, i) => i !== index))}
                    >
                        ✕
                    </button>
                </div>
            ))}
            <button
                type="button"
                className="link-button"
                onClick={() => onChange([...items, { amount: '1d4', damageType: 'fire' }])}
            >
                {addLabel}
            </button>
        </>
    );
}
