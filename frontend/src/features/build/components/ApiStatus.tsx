import { useEffect, useState } from 'react';

import { checkHealth } from '../../../api/client';

type Status = { state: 'checking' | 'ok' | 'error'; message: string };

const CHECKING: Status = { state: 'checking', message: 'Checking the simulator…' };
const ONLINE: Status = { state: 'ok', message: 'Simulator online' };
export const UNREACHABLE =
    "The simulator server isn't reachable right now. Your build is safe in this browser.";

/** A small dot that says whether the simulator's server answers, with a retry when it doesn't. */
export function ApiStatus() {
    const [status, setStatus] = useState<Status>(CHECKING);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let cancelled = false;
        const settle = (next: Status) => {
            if (!cancelled) {
                setStatus(next);
            }
        };
        checkHealth()
            .then((response) => settle(response.status === 'ok' ? ONLINE : { state: 'error', message: UNREACHABLE }))
            .catch(() => settle({ state: 'error', message: UNREACHABLE }));
        return () => {
            cancelled = true;
        };
    }, [attempt]);

    function retry() {
        setStatus(CHECKING);
        setAttempt((current) => current + 1);
    }

    return (
        <p className="api-status" role="status">
            <span className={`status-dot status-${status.state}`} aria-hidden="true" />
            {status.message}
            {status.state === 'error' ? (
                <button type="button" className="link-button" onClick={retry}>
                    Try again
                </button>
            ) : null}
        </p>
    );
}
