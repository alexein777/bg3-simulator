import type { AttackBonusComponentRequest } from '../../../api/types';
import { SourceRefFields } from './SourceRefFields';

type AttackBonusComponentRowProps = {
    component: AttackBonusComponentRequest;
    canRemove: boolean;
    onChange: (component: AttackBonusComponentRequest) => void;
    onRemove: () => void;
};

export function AttackBonusComponentRow({
    component,
    canRemove,
    onChange,
    onRemove,
}: AttackBonusComponentRowProps) {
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
                    value={component.flat}
                    onChange={(event) =>
                        onChange({ ...component, flat: Number(event.target.value) })
                    }
                />
            </label>

            <label>
                Dice pool (optional)
                <input
                    type="text"
                    placeholder="e.g. 1d4"
                    value={component.pool_label ?? ''}
                    onChange={(event) => onChange({ ...component, pool_label: event.target.value })}
                />
            </label>

            {canRemove ? (
                <button type="button" className="button-danger" onClick={onRemove}>
                    Remove
                </button>
            ) : null}
        </div>
    );
}
