import type { SiteConfig } from '../config';

export function PrivacyPage({ site }: { site: SiteConfig }) {
    return (
        <div className="page prose">
            <h1>Privacy</h1>
            <p className="lead">
                No accounts, no cookies, no ads, and no analytics or tracking. The only personal data the site
                handles is your IP address.
            </p>

            <h2>In your browser</h2>
            <p>
                Your build, target, settings and saved builds are kept in this browser's local storage, so they're
                still here next time. They stay on your device, except the build and target you send when you run
                a simulation. To remove them, delete your saved builds, or clear this site's data in your browser's
                settings.
            </p>

            <h2>On the server</h2>
            <p>
                When you run a simulation, your browser sends the build and the target to the server, which
                computes the result and sends it back. The server keeps recent results in memory, so the same
                request is answered at once, until newer results replace them or it restarts. What you send isn't
                written to disk, and it doesn't include your character's name.
            </p>

            <h2>Logs</h2>
            <p>
                Like most websites, the server logs each request: the time, your IP address, the page or simulation
                requested, and whether it worked. The logs are used to stop one visitor from overloading the server
                and to fix problems. They're deleted after {site.logRetentionDays} days, and never shared or sold.
                To limit how fast simulations can be run, the server also keeps each visitor's address in memory
                for one minute.
            </p>

            <h2>Donations</h2>
            <p>
                If you donate, the payment happens on the donation service's own site, under its privacy policy.
            </p>

            {site.feedbackUrl === null ? null : (
                <>
                    <h2>Questions</h2>
                    <p>
                        Ask through the <a href={site.feedbackUrl}>feedback page</a>.
                    </p>
                </>
            )}
        </div>
    );
}
