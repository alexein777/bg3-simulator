import { useEffect, useState } from 'react';

import { checkHealth } from '../../../api/client';

export function HealthPanel() {
    const [status, setStatus] = useState<'loading' | 'ok' | 'error'>('loading');
    const [message, setMessage] = useState('Checking API health...');

    useEffect(() => {
        let cancelled = false;

        void checkHealth()
            .then((response) => {
                if (cancelled) {
                    return;
                }
                if (response.status === 'ok') {
                    setStatus('ok');
                    setMessage('Backend is reachable.');
                    return;
                }
                setStatus('error');
                setMessage(`Unexpected status: ${response.status}`);
            })
            .catch((error: unknown) => {
                if (cancelled) {
                    return;
                }
                setStatus('error');
                setMessage(error instanceof Error ? error.message : 'Health check failed.');
            });

        return () => {
            cancelled = true;
        };
    }, []);

    const dotClass = status === 'ok' ? 'status-dot ok' : status === 'error' ? 'status-dot fail' : 'status-dot';

    return (
        <section className="card" aria-live="polite">
            <h2>API Health</h2>
            <p className="status-line">
                <span className={dotClass} aria-hidden="true" />
                <span>{message}</span>
            </p>
        </section>
    );
}
