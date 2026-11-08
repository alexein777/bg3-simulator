import type { ReactNode } from 'react';

type ToggleFieldProps = {
    id: string;
    label: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
    description?: ReactNode;
};

/** A checkbox with a bold label and an optional one-line explanation. */
export function ToggleField({ id, label, checked, onChange, description }: ToggleFieldProps) {
    return (
        <div className="toggle">
            <input
                id={id}
                type="checkbox"
                checked={checked}
                onChange={(event) => onChange(event.target.checked)}
            />
            <label htmlFor={id}>
                <span className="toggle-label">{label}</span>
                {description ? <span className="toggle-description">{description}</span> : null}
            </label>
        </div>
    );
}
