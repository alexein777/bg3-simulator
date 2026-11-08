import { DAMAGE_TYPES } from '../plan';
import type { DamageComponentRequest, DamageType } from '../../../api/types';
import { SourceRefFields } from './SourceRefFields';

type DamageComponentRowProps = {
    component: DamageComponentRequest;
    canRemove: boolean;
    onChange: (component: DamageComponentRequest) => void;
    onRemove: () => void;
};

export function DamageComponentRow({
    component,
    canRemove,
    onChange,
    onRemove,
}: DamageComponentRowProps) {
    return (
        <div className="nested-row">
            <SourceRefFields
                source={component.source}
                onChange={(source) => onChange({ ...component, source })}
            />

            <label>
                Flat bonus
                <input
                    type="number"
                    value={component.flat_bonus}
                    onChange={(event) =>
                        onChange({ ...component, flat_bonus: Number(event.target.value) })
                    }
                />
            </label>

            <label>
                Dice pool (optional)
                <input
                    type="text"
                    placeholder="e.g. 1d6"
                    value={component.pool_label ?? ''}
                    onChange={(event) => onChange({ ...component, pool_label: event.target.value })}
                />
            </label>

            <label>
                Damage type
                <select
                    value={component.damage_type}
                    onChange={(event) =>
                        onChange({ ...component, damage_type: event.target.value as DamageType })
                    }
                >
                    {DAMAGE_TYPES.map((type) => (
                        <option key={type} value={type}>
                            {type}
                        </option>
                    ))}
                </select>
            </label>

            {canRemove ? (
                <button type="button" className="button-danger" onClick={onRemove}>
                    Remove
                </button>
            ) : null}
        </div>
    );
}
