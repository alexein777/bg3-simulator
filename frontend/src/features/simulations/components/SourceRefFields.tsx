import { SOURCE_KINDS } from '../plan';
import type { SourceKind, SourceRefRequest } from '../../../api/types';

type SourceRefFieldsProps = {
    source: SourceRefRequest;
    onChange: (source: SourceRefRequest) => void;
};

export function SourceRefFields({ source, onChange }: SourceRefFieldsProps) {
    return (
        <>
            <label>
                Source kind
                <select
                    value={source.kind}
                    onChange={(event) =>
                        onChange({ ...source, kind: event.target.value as SourceKind })
                    }
                >
                    {SOURCE_KINDS.map((kind) => (
                        <option key={kind} value={kind}>
                            {kind}
                        </option>
                    ))}
                </select>
            </label>

            <label>
                Source name
                <input
                    type="text"
                    value={source.name}
                    onChange={(event) => onChange({ ...source, name: event.target.value })}
                />
            </label>
        </>
    );
}
