import { afterEach, describe, expect, test, vi } from 'vitest';

import { ApiError, checkHealth, simulateTurns } from './client';
import type { TurnSimulationRequest } from './types';

function reply(status: number, body: string, headers: Record<string, string> = {}) {
    return vi.fn(async () => new Response(body, { status, headers }));
}

async function failure(fetchMock: ReturnType<typeof reply>): Promise<ApiError> {
    vi.stubGlobal('fetch', fetchMock);
    try {
        await simulateTurns({} as TurnSimulationRequest);
    } catch (error) {
        return error as ApiError;
    }
    throw new Error('expected the request to fail');
}

const apiError = (code: string, message: string) => JSON.stringify({ error: { code, message } });

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('API errors', () => {
    test("show the API's own message, with how long to wait", async () => {
        const error = await failure(
            reply(429, apiError('rate_limited', "You're running simulations faster than the server allows. Try again in 12 seconds."), {
                'Retry-After': '12',
            }),
        );

        expect(error).toBeInstanceOf(ApiError);
        expect(error.message).toBe(
            "You're running simulations faster than the server allows. Try again in 12 seconds.",
        );
        expect(error.status).toBe(429);
        expect(error.retryAfter).toBe(12);
    });

    test('a busy server and a request over the limits read as the API wrote them', async () => {
        const busy = await failure(
            reply(503, apiError('server_busy', 'The simulator is busy with other runs. Try again in a few seconds.'), {
                'Retry-After': '5',
            }),
        );
        const tooBig = await failure(
            reply(422, apiError('use_case_validation_error', 'A run can simulate at most 100,000 turns; this one asked for 200,000.')),
        );

        expect([busy.status, busy.retryAfter, busy.message]).toEqual([
            503,
            5,
            'The simulator is busy with other runs. Try again in a few seconds.',
        ]);
        expect([tooBig.status, tooBig.retryAfter]).toEqual([422, null]);
        expect(tooBig.message).toBe('A run can simulate at most 100,000 turns; this one asked for 200,000.');
    });

    test.each([
        ['plain text', 'sweep exploded'],
        ['JSON without an error message', JSON.stringify({ detail: [{ msg: 'field required' }] })],
        ['JSON null', 'null'],
    ])('any other body (%s) keeps the raw status and text', async (_, body) => {
        const error = await failure(reply(422, body, { 'Retry-After': 'soon' }));

        expect(error.message).toBe(`API request failed (422): ${body}`);
        expect(error.retryAfter).toBeNull();
    });

    test('a health check failure is an ApiError too', async () => {
        vi.stubGlobal('fetch', reply(502, 'Bad Gateway'));

        await expect(checkHealth()).rejects.toMatchObject({ status: 502, message: 'API request failed (502): Bad Gateway' });
    });
});
