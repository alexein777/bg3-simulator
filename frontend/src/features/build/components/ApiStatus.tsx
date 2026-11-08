import { useEffect, useState } from 'react';

import { checkHealth } from '../../../api/client';

type Status = { state: 'checking' | 'ok' | 'error'; message: string };

/** A small dot that says whether the backend is reachable. */
export function ApiStatus() {
    const [status, setStatus] = useState<Status>({
        state: 'checking',
        message: 'Checking backend…',
    });

    useEffect(() => {
        let cancelled = false;
        checkHealth()
            .then((response) => {
                if (!cancelled) {
                    setStatus(
                        response.status === 'ok'
                            ? { state: 'ok', message: 'Backend connected' }
                            : { state: 'error', message: `Backend says: ${response.status}` },
                    );
                }
            })
            .catch((error: unknown) => {
                if (!cancelled) {
                    setStatus({
                        state: 'error',
                        message:
                            error instanceof Error
                                ? `Backend unreachable: ${error.message}`
                                : 'Backend unreachable',
                    });
                }
            });
        return () => {
            cancelled = true;
        };
    }, []);

    return (
        <p className="api-status" role="status">
            <span className={`status-dot status-${status.state}`} aria-hidden="true" />
            {status.message}
        </p>
    );
}
