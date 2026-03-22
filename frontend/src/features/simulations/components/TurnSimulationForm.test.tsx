import userEvent from '@testing-library/user-event';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';

import { TurnSimulationForm } from './TurnSimulationForm';

describe('TurnSimulationForm', () => {
    test('submits request and renders returned result metrics', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({
                ok: true,
                json: async () => ({
                    sample_size: 1000,
                    seed: 123,
                    metrics: {
                        mean_damage: 18.5,
                        stddev_damage: 4.2,
                        median_damage: 17,
                        p90_damage: 30,
                        p95_damage: 35,
                        max_damage: 42,
                        total_damage: 18500,
                        zero_damage_rate: 0.12,
                        hit_rate: 0.76,
                        crit_rate: 0.08,
                        miss_rate: 0.24,
                        nat1_rate: 0.05,
                    },
                }),
            }),
        );

        render(<TurnSimulationForm />);

        await userEvent.clear(screen.getByLabelText('Iterations'));
        await userEvent.type(screen.getByLabelText('Iterations'), '1000');
        await userEvent.click(screen.getByRole('button', { name: 'Run simulation' }));

        await waitFor(() => {
            expect(screen.getByText('Turn Result')).toBeInTheDocument();
        });
        expect(screen.getByText('Sample size:')).toBeInTheDocument();
        expect(screen.getByText('Mean: 18.50')).toBeInTheDocument();
    });
});
