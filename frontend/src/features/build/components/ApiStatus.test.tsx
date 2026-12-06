import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { ApiStatus, UNREACHABLE } from './ApiStatus';

function stubHealth(...results: Promise<unknown>[]) {
    const fetchMock = vi.fn();
    for (const result of results) {
        fetchMock.mockReturnValueOnce(result);
    }
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
}

const healthy = () => Promise.resolve({ ok: true, json: async () => ({ status: 'ok' }) });

test('says the simulator is online when /health answers ok', async () => {
    stubHealth(healthy());
    render(<ApiStatus />);

    expect(screen.getByText('Checking the simulator…')).toBeInTheDocument();
    expect(await screen.findByText('Simulator online')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
});

test('an unexpected health status counts as unreachable', async () => {
    stubHealth(Promise.resolve({ ok: true, json: async () => ({ status: 'degraded' }) }));
    render(<ApiStatus />);

    expect(await screen.findByText(UNREACHABLE)).toBeInTheDocument();
});

test('an unreachable server reassures the player, and Try again checks again', async () => {
    const fetchMock = stubHealth(Promise.reject(new TypeError('Failed to fetch')), healthy());
    const user = userEvent.setup();
    render(<ApiStatus />);

    expect(
        await screen.findByText(
            "The simulator server isn't reachable right now. Your build is safe in this browser.",
        ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Simulator online')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
});
