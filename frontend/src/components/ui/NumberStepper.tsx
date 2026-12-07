import { useState, type ReactNode } from 'react';

type NumberStepperProps = {
    id: string;
    label: string;
    value: number;
    min: number;
    max: number;
    onChange: (value: number) => void;
    /** Shown next to the label, e.g. the ability modifier. */
    badge?: ReactNode;
    /** The − and + buttons; off for a compact field that is only typed in. */
    buttons?: boolean;
};

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

/**
 * A whole-number input, with − and + buttons unless `buttons` is off. Typing reports only in-range
 * values, so the parent never sees an invalid number. Half-typed text (e.g.
 * "1" on the way to "16") stays in the box until the field loses focus.
 */
export function NumberStepper({ id, label, value, min, max, onChange, badge, buttons = true }: NumberStepperProps) {
    const [draft, setDraft] = useState<string | null>(null);

    function onType(text: string): void {
        setDraft(text);
        const parsed = Number(text);
        if (text.trim() !== '' && Number.isInteger(parsed) && parsed >= min && parsed <= max) {
            onChange(parsed);
        }
    }

    function step(delta: number): void {
        setDraft(null);
        onChange(clamp(value + delta, min, max));
    }

    return (
        <div className="field">
            <div className="field-label-row">
                <label htmlFor={id}>{label}</label>
                {badge ? <span className="badge">{badge}</span> : null}
            </div>
            <div className="stepper">
                {buttons ? (
                    <button
                        type="button"
                        className="stepper-button"
                        aria-label={`Decrease ${label}`}
                        disabled={value <= min}
                        onClick={() => step(-1)}
                    >
                        −
                    </button>
                ) : null}
                <input
                    id={id}
                    type="number"
                    inputMode="numeric"
                    min={min}
                    max={max}
                    value={draft ?? String(value)}
                    onChange={(event) => onType(event.target.value)}
                    onBlur={() => setDraft(null)}
                />
                {buttons ? (
                    <button
                        type="button"
                        className="stepper-button"
                        aria-label={`Increase ${label}`}
                        disabled={value >= max}
                        onClick={() => step(1)}
                    >
                        +
                    </button>
                ) : null}
            </div>
        </div>
    );
}
