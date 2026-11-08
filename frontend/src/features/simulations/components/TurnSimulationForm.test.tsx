import userEvent from '@testing-library/user-event';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';

import type { TurnSimulationRequest } from '../../../api/types';
import { TurnSimulationForm } from './TurnSimulationForm';

const RESPONSE = {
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
};

function stubFetch(response: { ok: boolean; json?: unknown; text?: string }) {
    const fetchMock = vi.fn().mockResolvedValue({
        ok: response.ok,
        status: response.ok ? 200 : 422,
        json: async () => response.json,
        text: async () => response.text ?? '',
    });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
}

function sentPayload(fetchMock: ReturnType<typeof vi.fn>): TurnSimulationRequest {
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    return JSON.parse(init.body as string) as TurnSimulationRequest;
}

describe('TurnSimulationForm', () => {
    test('submits the plan and renders returned result metrics', async () => {
        const fetchMock = stubFetch({ ok: true, json: RESPONSE });
        render(<TurnSimulationForm />);

        await userEvent.clear(screen.getByLabelText('Iterations'));
        await userEvent.type(screen.getByLabelText('Iterations'), '1000');
        await userEvent.click(screen.getByRole('button', { name: 'Run simulation' }));

        await waitFor(() => {
            expect(screen.getByText('Turn Result')).toBeInTheDocument();
        });
        expect(screen.getByText('Mean: 18.50')).toBeInTheDocument();

        const payload = sentPayload(fetchMock);
        expect(payload).toMatchObject({
            iterations: 1000,
            target_ac: 16,
            seed: 42,
            budget_spec: { actions: 1, bonus_actions: 1 },
        });
        expect(payload.plan.steps).toHaveLength(1);
        expect(payload.plan.steps[0]).toMatchObject({
            name: 'Step 1',
            cost: { kind: 'action', amount: 1 },
            attack: { name: 'Attack 1', crit_min: 20 },
        });
    });

    test('blocks submission while the plan exceeds the budget', async () => {
        const fetchMock = stubFetch({ ok: true, json: RESPONSE });
        render(<TurnSimulationForm />);

        await userEvent.click(screen.getByRole('button', { name: '+ Add step' }));

        expect(screen.getByText('Plan spends 2 action(s), but budget allows 1.')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Run simulation' })).toBeDisabled();

        await userEvent.selectOptions(
            screen.getByLabelText('Action type', { selector: '#cost-kind-1' }),
            'bonus_action',
        );

        expect(screen.getByRole('button', { name: 'Run simulation' })).toBeEnabled();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    test('shows the API error message when the request fails', async () => {
        stubFetch({
            ok: false,
            text: '{"error":{"code":"invalid_input","message":"Unsupported die: d7"}}',
        });
        render(<TurnSimulationForm />);

        await userEvent.click(screen.getByRole('button', { name: 'Run simulation' }));

        await waitFor(() => {
            expect(screen.getByText(/Unsupported die: d7/)).toBeInTheDocument();
        });
        expect(screen.queryByText('Turn Result')).not.toBeInTheDocument();
    });

    test('rejects a non-integer seed without calling the API', async () => {
        const fetchMock = stubFetch({ ok: true, json: RESPONSE });
        render(<TurnSimulationForm />);

        await userEvent.clear(screen.getByLabelText('Seed (optional)'));
        await userEvent.type(screen.getByLabelText('Seed (optional)'), '1.5');
        await userEvent.click(screen.getByRole('button', { name: 'Run simulation' }));

        expect(screen.getByText('Seed must be an integer or empty.')).toBeInTheDocument();
        expect(fetchMock).not.toHaveBeenCalled();
    });
});
