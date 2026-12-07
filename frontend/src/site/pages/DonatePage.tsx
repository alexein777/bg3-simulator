import type { SiteConfig } from '../config';

export function DonatePage({ site }: { site: SiteConfig }) {
    return (
        <div className="page prose">
            <h1>Support the simulator</h1>
            <p>
                The simulator is free, with no ads and no accounts, and it will stay that way. It runs on a small
                rented server. Donations help pay for the server and the domain, and for the time that goes into
                new rules and features.
            </p>
            <p>Donations are a thank-you, not a purchase: they don't unlock anything.</p>
            {site.donateUrl === null ? (
                <p className="notice">Donations aren't open yet. They will be when the site launches.</p>
            ) : (
                <p>
                    <a className="button-primary" href={site.donateUrl} target="_blank" rel="noopener noreferrer">
                        Donate
                    </a>
                </p>
            )}
            <h2>Other ways to help</h2>
            <p>
                Tell other players about it, and{' '}
                <a href={site.issuesUrl} target="_blank" rel="noopener noreferrer">
                    report anything that looks wrong
                </a>
                .
            </p>
        </div>
    );
}
