import { render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { ApiStatus } from './ApiStatus';

function stubHealth(result: Promise<unknown>) {
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(result));
}

test('says the backend is connected when /health answers ok', async () => {
    stubHealth(Promise.resolve({ ok: true, json: async () => ({ status: 'ok' }) }));
    render(<ApiStatus />);

    expect(screen.getByText('Checking backend…')).toBeInTheDocument();
    expect(await screen.findByText('Backend connected')).toBeInTheDocument();
});

test('reports an unexpected status', async () => {
    stubHealth(Promise.resolve({ ok: true, json: async () => ({ status: 'degraded' }) }));
    render(<ApiStatus />);

    expect(await screen.findByText('Backend says: degraded')).toBeInTheDocument();
});

test('reports an unreachable backend', async () => {
    stubHealth(Promise.reject(new TypeError('Failed to fetch')));
    render(<ApiStatus />);

    expect(await screen.findByText('Backend unreachable: Failed to fetch')).toBeInTheDocument();
});
