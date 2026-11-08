import type {
    AcSweepRequest,
    AcSweepResponse,
    HealthResponse,
    TurnSimulationRequest,
    TurnSimulationResponse,
} from './types';

const API_BASE_URL =
    import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') ?? 'http://localhost:8000';

async function parseJson<T>(response: Response): Promise<T> {
    if (!response.ok) {
        const text = await response.text();
        throw new Error(`API request failed (${response.status}): ${text}`);
    }
    return (await response.json()) as T;
}

async function postJson<T>(path: string, payload: unknown): Promise<T> {
    const response = await fetch(`${API_BASE_URL}${path}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
        },
        body: JSON.stringify(payload),
    });
    return parseJson<T>(response);
}

export async function checkHealth(): Promise<HealthResponse> {
    const response = await fetch(`${API_BASE_URL}/health`, {
        method: 'GET',
        headers: {
            Accept: 'application/json',
        },
    });

    return parseJson<HealthResponse>(response);
}

export async function simulateTurns(
    payload: TurnSimulationRequest,
): Promise<TurnSimulationResponse> {
    return postJson<TurnSimulationResponse>('/api/v1/simulations/turns', payload);
}

export async function sweepAc(payload: AcSweepRequest): Promise<AcSweepResponse> {
    return postJson<AcSweepResponse>('/api/v1/simulations/sweep/ac', payload);
}
