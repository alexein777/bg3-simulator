import type {
    HealthResponse,
    TurnSimulationRequest,
    TurnSimulationResponse,
} from '../features/simulations/types';

const API_BASE_URL =
    import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') ?? 'http://localhost:8000';

async function parseJson<T>(response: Response): Promise<T> {
    if (!response.ok) {
        const text = await response.text();
        throw new Error(`API request failed (${response.status}): ${text}`);
    }
    return (await response.json()) as T;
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
    const response = await fetch(`${API_BASE_URL}/api/v1/simulations/turns`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
        },
        body: JSON.stringify(payload),
    });

    return parseJson<TurnSimulationResponse>(response);
}
