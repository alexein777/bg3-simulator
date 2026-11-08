export type SegmentOption<T extends string> = {
    value: T;
    label: string;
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
};

/** A row of mutually exclusive choices, built on native radio buttons. */
export function SegmentedControl<T extends string>({
    name,
    label,
    value,
    options,
    onChange,
    hideLabel = false,
}: SegmentedControlProps<T>) {
    return (
        <fieldset className="segmented">
            <legend className={hideLabel ? 'visually-hidden' : undefined}>{label}</legend>
            <div className="segmented-options">
                {options.map((option) => (
                    <label
                        key={option.value}
                        className={option.value === value ? 'segment selected' : 'segment'}
                    >
                        <input
                            type="radio"
                            name={name}
                            value={option.value}
                            checked={option.value === value}
                            onChange={() => onChange(option.value)}
                        />
                        {option.label}
                    </label>
                ))}
            </div>
        </fieldset>
    );
}
