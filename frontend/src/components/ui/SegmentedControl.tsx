export type SegmentOption<T extends string> = {
    value: T;
    label: string;
    /** A tooltip explaining the option. */
    title?: string;
    /** Shown, but can't be picked. */
    disabled?: boolean;
};

type SegmentedControlProps<T extends string> = {
    /** Unique per page: it names the radio group. */
    name: string;
    label: string;
    value: T;
    options: readonly SegmentOption<T>[];
    onChange: (value: T) => void;
    /** Hide the legend visually (it stays available to screen readers). */
    hideLabel?: boolean;
    /** Extra class for a styling variant. */
    className?: string;
};

/** A row of mutually exclusive choices, built on native radio buttons. */
export function SegmentedControl<T extends string>({
    name,
    label,
    value,
    options,
    onChange,
    hideLabel = false,
    className,
}: SegmentedControlProps<T>) {
    return (
        <fieldset className={className ? `segmented ${className}` : 'segmented'}>
            <legend className={hideLabel ? 'visually-hidden' : undefined}>{label}</legend>
            <div className="segmented-options">
                {options.map((option) => (
                    <label
                        key={option.value}
                        className={[
                            'segment',
                            option.value === value ? 'selected' : null,
                            option.disabled ? 'disabled' : null,
                        ]
                            .filter(Boolean)
                            .join(' ')}
                        title={option.title}
                    >
                        <input
                            type="radio"
                            name={name}
                            value={option.value}
                            checked={option.value === value}
                            disabled={option.disabled}
                            onChange={() => onChange(option.value)}
                        />
                        {option.label}
                    </label>
                ))}
            </div>
        </fieldset>
    );
}
