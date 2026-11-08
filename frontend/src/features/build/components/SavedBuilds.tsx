import type { Build } from '../model';
import { jsonEqual } from '../runs';
import type { SavedBuild } from '../storage';

function savedAtLabel(savedAt: string): string | undefined {
    const date = new Date(savedAt);
    return Number.isNaN(date.getTime())
        ? undefined
        : `Saved ${date.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}`;
}

type SavedBuildsProps = {
    build: Build;
    saved: SavedBuild[];
    /** A storage problem to show, if any. */
    notice: string | null;
    onSave: (name: string) => void;
    onLoad: (build: Build) => void;
    onDelete: (name: string) => void;
    onDismissNotice: () => void;
};

/** The user's named builds: save the editor's build, load one, or delete one. */
export function SavedBuilds({
    build,
    saved,
    notice,
    onSave,
    onLoad,
    onDelete,
    onDismissNotice,
}: SavedBuildsProps) {
    const name = build.character.name.trim();
    const sameName = saved.find((entry) => entry.name === name);
    const alreadySaved = sameName !== undefined && jsonEqual(sameName.build, build);

    function save(): void {
        if (sameName && !window.confirm(`Replace your saved build "${name}" with this one?`)) {
            return;
        }
        onSave(name);
    }

    function remove(entry: SavedBuild): void {
        if (window.confirm(`Delete your saved build "${entry.name}"?`)) {
            onDelete(entry.name);
        }
    }

    return (
        <div className="saved-builds">
            <div className="presets" role="group" aria-label="Your builds">
                <span className="hint">Your builds:</span>
                {saved.length === 0 ? <span className="hint">none yet</span> : null}
                {saved.map((entry) => {
                    const isCurrent = jsonEqual(entry.build, build);
                    return (
                        <span className={isCurrent ? 'saved-chip is-current' : 'saved-chip'} key={entry.name}>
                            <button
                                type="button"
                                className="chip-button"
                                title={savedAtLabel(entry.savedAt)}
                                aria-current={isCurrent ? 'true' : undefined}
                                onClick={() => onLoad(entry.build)}
                            >
                                {entry.name}
                            </button>
                            <button
                                type="button"
                                className="chip-delete"
                                aria-label={`Delete ${entry.name}`}
                                onClick={() => remove(entry)}
                            >
                                ×
                            </button>
                        </span>
                    );
                })}
                <button
                    type="button"
                    className="button-secondary"
                    disabled={name === '' || alreadySaved}
                    onClick={save}
                >
                    {alreadySaved ? 'Saved' : 'Save build'}
                </button>
            </div>
            {name === '' ? <p className="hint">Name your build to save it.</p> : null}
            {notice ? (
                <p className="storage-notice" role="status">
                    {notice}{' '}
                    <button type="button" className="link-button" onClick={onDismissNotice}>
                        Dismiss
                    </button>
                </p>
            ) : null}
        </div>
    );
}
