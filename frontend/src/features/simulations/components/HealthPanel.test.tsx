import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';

import { HealthPanel } from './HealthPanel';

describe('HealthPanel', () => {
    test('shows healthy status when backend responds ok', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({
                ok: true,
                json: async () => ({ status: 'ok' }),
            }),
        );

        render(<HealthPanel />);

        await waitFor(() => {
            expect(screen.getByText('Backend is reachable.')).toBeInTheDocument();
        });
    });
});
