import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { expect, test, vi } from 'vitest';

import { updateCharacter } from '../model';
import { CHAMPION_FIGHTER, THIEF_ROGUE } from '../presets';
import { SavedBuilds } from './SavedBuilds';

const ROGUE = THIEF_ROGUE.build;
const FIGHTER = CHAMPION_FIGHTER.build;
const SAVED = [
    { name: 'Thief Rogue 4', build: ROGUE, savedAt: '2026-11-08T17:05:00.000Z' },
    { name: 'Champion Fighter 4', build: FIGHTER, savedAt: 'not a date' },
];

type Props = ComponentProps<typeof SavedBuilds>;

function renderSaved(props: Partial<Props>) {
    const handlers = {
        onSave: vi.fn(),
        onLoad: vi.fn(),
        onDelete: vi.fn(),
        onDismissNotice: vi.fn(),
    };
    render(<SavedBuilds build={ROGUE} saved={[]} notice={null} {...handlers} {...props} />);
    return handlers;
}

const group = () => screen.getByRole('group', { name: 'Your builds' });

test('saves the build under its name', async () => {
    const user = userEvent.setup();
    const { onSave } = renderSaved({});
    expect(within(group()).getByText('none yet')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save build' }));

    expect(onSave).toHaveBeenCalledWith('Thief Rogue 4');
});

test('a build needs a name to be saved', () => {
    renderSaved({ build: updateCharacter(ROGUE, { name: '   ' }) });

    expect(screen.getByRole('button', { name: 'Save build' })).toBeDisabled();
    expect(screen.getByText('Name your build to save it.')).toBeInTheDocument();
});

test('replacing a saved build of the same name asks first', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    const changed = updateCharacter(ROGUE, { level: 5 });
    const { onSave } = renderSaved({ build: changed, saved: SAVED });

    await user.click(screen.getByRole('button', { name: 'Save build' }));
    expect(onSave).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Save build' }));

    expect(confirm).toHaveBeenCalledWith('Replace your saved build "Thief Rogue 4" with this one?');
    expect(onSave).toHaveBeenCalledWith('Thief Rogue 4');
});

test('marks the saved build the editor matches, and has nothing new to save', () => {
    renderSaved({ build: ROGUE, saved: SAVED });

    expect(within(group()).getByRole('button', { name: 'Thief Rogue 4' })).toHaveAttribute(
        'aria-current',
        'true',
    );
    expect(within(group()).getByRole('button', { name: 'Champion Fighter 4' })).not.toHaveAttribute(
        'aria-current',
    );
    expect(screen.getByRole('button', { name: 'Saved' })).toBeDisabled();
    expect(within(group()).getByRole('button', { name: 'Thief Rogue 4' })).toHaveAttribute(
        'title',
        expect.stringMatching(/^Saved 8 Nov 2026/),
    );
});

test('loads a saved build, and deletes one after asking', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    const { onLoad, onDelete } = renderSaved({ saved: SAVED });

    await user.click(within(group()).getByRole('button', { name: 'Champion Fighter 4' }));
    expect(onLoad).toHaveBeenCalledWith(FIGHTER);

    await user.click(screen.getByRole('button', { name: 'Delete Champion Fighter 4' }));
    expect(onDelete).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Delete Champion Fighter 4' }));
    expect(confirm).toHaveBeenLastCalledWith('Delete your saved build "Champion Fighter 4"?');
    expect(onDelete).toHaveBeenCalledWith('Champion Fighter 4');
});

test('shows a storage notice until it is dismissed', async () => {
    const user = userEvent.setup();
    const { onDismissNotice } = renderSaved({ notice: 'Something went wrong.' });

    expect(screen.getByRole('status')).toHaveTextContent('Something went wrong.');
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));

    expect(onDismissNotice).toHaveBeenCalledOnce();
});
