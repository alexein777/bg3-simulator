// Editable rows of bonuses from gear and effects (S12), each with an optional
// name: attack roll bonuses, extra damage on a hit (also a weapon's own), and
// spell save DC bonuses. The caller places the rows and an AddRowButton.
import type { ReactNode } from 'react';

import type { DamageType } from '../../../api/types';
import { NumberStepper } from '../../../components/ui/NumberStepper';
import { SelectField, type SelectOption } from '../../../components/ui/SelectField';
import type { AttackRollBonus, BonusRoll, ExtraDamage, SaveDcBonus } from '../model';
import {
    BONUS_DICE,
    EXTRA_DAMAGE_TYPES,
    MAX_BONUS_DICE,
    MAX_BONUS_FLAT,
    MAX_BONUS_ROWS,
    MAX_NAME_LENGTH,
    type BonusDie,
} from '../rules';

const DIE_OPTIONS: SelectOption[] = BONUS_DICE.map((die) => ({ value: die, label: die }));
const DAMAGE_TYPE_OPTIONS: SelectOption[] = EXTRA_DAMAGE_TYPES.map((type) => ({
    value: type,
    label: type[0].toUpperCase() + type.slice(1),
}));

type RowsProps<T> = {
    idPrefix: string;
    /** What one row is, e.g. "Extra spell damage": each row is "<label> <n>". */
    label: string;
    /** An example name, shown while the name is blank. */
    example: string;
    rows: T[];
    onChange: (rows: T[]) => void;
};

/** The rows, each a group with a name field, its own fields, and a remove button. */
function Rows<T extends { name: string }>({
    idPrefix,
    label,
    example,
    rows,
    onChange,
    fields,
}: RowsProps<T> & {
    fields: (row: T, id: string, change: (changes: Partial<T>) => void) => ReactNode;
}) {
    return (
        <>
            {rows.map((row, index) => {
                const id = `${idPrefix}-${index}`;
                const change = (changes: Partial<T>) =>
                    onChange(rows.map((r, i) => (i === index ? { ...r, ...changes } : r)));
                return (
                    <div className="bonus-row" role="group" aria-label={`${label} ${index + 1}`} key={index}>
                        <div className="field bonus-name">
                            <label htmlFor={`${id}-name`}>Name (optional)</label>
                            <input
                                id={`${id}-name`}
                                type="text"
                                value={row.name}
                                maxLength={MAX_NAME_LENGTH}
                                placeholder={`e.g. ${example}`}
                                onChange={(event) => change({ name: event.target.value } as Partial<T>)}
                            />
                        </div>
                        {fields(row, id, change)}
                        <button
                            type="button"
                            className="icon-button danger"
                            aria-label={`Remove ${label[0].toLowerCase()}${label.slice(1)} ${index + 1}`}
                            onClick={() => onChange(rows.filter((_, i) => i !== index))}
                        >
                            ✕
                        </button>
                    </div>
                );
            })}
        </>
    );
}

/** Adds a row to `rows`; off once the list holds MAX_BONUS_ROWS. */
export function AddRowButton<T>({ label, rows, onAdd }: { label: string; rows: readonly T[]; onAdd: () => void }) {
    return (
        <button type="button" className="link-button" disabled={rows.length >= MAX_BONUS_ROWS} onClick={onAdd}>
            {label}
        </button>
    );
}

/** The number of dice, the die, and a flat amount: 2d6 + 3. */
function rollFields<T extends BonusRoll>(row: T, id: string, change: (changes: Partial<T>) => void) {
    return (
        <>
            <NumberStepper
                id={`${id}-dice`}
                label="Dice"
                value={row.count}
                min={0}
                max={MAX_BONUS_DICE}
                buttons={false}
                onChange={(count) => change({ count } as Partial<T>)}
            />
            <SelectField
                id={`${id}-die`}
                label="Die"
                value={row.die}
                options={DIE_OPTIONS}
                onChange={(die) => change({ die: die as BonusDie } as Partial<T>)}
            />
            <NumberStepper
                id={`${id}-flat`}
                label="Flat"
                value={row.flat}
                min={0}
                max={MAX_BONUS_FLAT}
                buttons={false}
                onChange={(flat) => change({ flat } as Partial<T>)}
            />
        </>
    );
}

export function AttackRollBonusRows(props: RowsProps<AttackRollBonus>) {
    return <Rows {...props} fields={rollFields} />;
}

export function ExtraDamageRows(props: RowsProps<ExtraDamage>) {
    return (
        <Rows
            {...props}
            fields={(row, id, change) => (
                <>
                    {rollFields(row, id, change)}
                    <SelectField
                        id={`${id}-type`}
                        label="Type"
                        value={row.damageType}
                        options={DAMAGE_TYPE_OPTIONS}
                        onChange={(damageType) => change({ damageType: damageType as DamageType })}
                    />
                </>
            )}
        />
    );
}

export function SaveDcBonusRows(props: RowsProps<SaveDcBonus>) {
    return (
        <Rows
            {...props}
            fields={(row, id, change) => (
                <NumberStepper
                    id={`${id}-flat`}
                    label="Bonus"
                    value={row.flat}
                    min={0}
                    max={MAX_BONUS_FLAT}
                    buttons={false}
                    onChange={(flat) => change({ flat })}
                />
            )}
        />
    );
}
