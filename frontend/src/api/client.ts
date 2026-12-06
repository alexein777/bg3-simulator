import type {
    AcSweepRequest,
    AcSweepResponse,
    HealthResponse,
    TurnSimulationRequest,
    TurnSimulationResponse,
} from './types';

const API_BASE_URL =
    import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') ?? 'http://localhost:8000';

/**
 * A failed API request. `message` is the API's own explanation when it sent
 * one (its `{"error": {"message"}}` body), written for players: e.g. a request
 * over the server's limits, or a busy server. `retryAfter` is the wait in
 * seconds the API asked for (429 and 503), or null.
 */
export class ApiError extends Error {
    constructor(
        message: string,
        readonly status: number,
        readonly retryAfter: number | null,
    ) {
        super(message);
        this.name = 'ApiError';
    }
}

/** The API's `{"error": {"message": ...}}` text, or null for any other body. */
function apiMessage(text: string): string | null {
    try {
        const body: unknown = JSON.parse(text);
        const error = (body as { error?: { message?: unknown } } | null)?.error;
        return typeof error?.message === 'string' ? error.message : null;
    } catch {
        return null;
    }
}

function retryAfterSeconds(response: Response): number | null {
    const seconds = Number(response.headers.get('Retry-After'));
    return Number.isInteger(seconds) && seconds > 0 ? seconds : null;
}

async function parseJson<T>(response: Response): Promise<T> {
    if (!response.ok) {
        const text = await response.text();
        throw new ApiError(
            apiMessage(text) ?? `API request failed (${response.status}): ${text}`,
            response.status,
            retryAfterSeconds(response),
        );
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
