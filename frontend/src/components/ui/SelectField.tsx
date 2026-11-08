import type { ReactNode } from 'react';

export type SelectOption = {
    value: string;
    label: string;
    /** Options with the same group are shown under one heading. */
    group?: string;
};

type SelectFieldProps = {
    id: string;
    label: string;
    value: string;
    options: readonly SelectOption[];
    onChange: (value: string) => void;
    disabled?: boolean;
    hint?: ReactNode;
};

function groupOptions(options: readonly SelectOption[]): [string | undefined, SelectOption[]][] {
    const groups = new Map<string | undefined, SelectOption[]>();
    for (const option of options) {
        groups.set(option.group, [...(groups.get(option.group) ?? []), option]);
    }
    return [...groups.entries()];
}

export function SelectField({ id, label, value, options, onChange, disabled, hint }: SelectFieldProps) {
    const renderOption = (option: SelectOption) => (
        <option key={option.value} value={option.value}>
            {option.label}
        </option>
    );

    return (
        <div className="field">
            <label htmlFor={id}>{label}</label>
            <select
                id={id}
                value={value}
                disabled={disabled}
                onChange={(event) => onChange(event.target.value)}
            >
                {groupOptions(options).map(([group, grouped]) =>
                    group === undefined ? (
                        grouped.map(renderOption)
                    ) : (
                        <optgroup key={group} label={group}>
                            {grouped.map(renderOption)}
                        </optgroup>
                    ),
                )}
            </select>
            {hint ? <p className="hint">{hint}</p> : null}
        </div>
    );
}
