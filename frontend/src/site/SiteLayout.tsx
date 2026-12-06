import { useEffect, useRef, type ReactNode } from 'react';

import { RULES_SOURCE_URL, type SiteConfig } from './config';
import { Link } from './router';

/** The header's links. The site name links home. */
const NAV_ITEMS = [
    { path: '/guide', label: 'Guide' },
    { path: '/simulator', label: 'Simulator' },
    { path: '/donate', label: 'Donate' },
] as const;

type SiteLayoutProps = {
    site: SiteConfig;
    path: string;
    children: ReactNode;
};

/** The header, the page, and the footer, on every page. */
export function SiteLayout({ site, path, children }: SiteLayoutProps) {
    const main = useRef<HTMLElement>(null);
    // The page the visitor arrived on; cleared at the first move. Compared by
    // path rather than a "first render" flag, because StrictMode runs effects
    // twice on mount.
    const arrivalPath = useRef<string | null>(path);

    // After moving to another page, start screen readers and keyboards at its
    // content, as a full page load would. Not on the page the visitor arrived on.
    useEffect(() => {
        if (path !== arrivalPath.current) {
            arrivalPath.current = null;
            main.current?.focus({ preventScroll: true });
        }
    }, [path]);

    return (
        <div className="site">
            <a className="skip-link" href="#main">
                Skip to content
            </a>
            <header className="site-header">
                <Link className="site-name" to="/" aria-current={path === '/' ? 'page' : undefined}>
                    {site.name}
                </Link>
                <nav aria-label="Site">
                    <ul className="site-nav">
                        {NAV_ITEMS.map((item) => (
                            <li key={item.path}>
                                <Link to={item.path} aria-current={path === item.path ? 'page' : undefined}>
                                    {item.label}
                                </Link>
                            </li>
                        ))}
                    </ul>
                </nav>
            </header>
            <main id="main" ref={main} tabIndex={-1}>
                {children}
            </main>
            <SiteFooter site={site} />
        </div>
    );
}

export function SiteFooter({ site }: { site: SiteConfig }) {
    return (
        <footer className="site-footer">
            <p className="disclaimer">
                Unofficial fan project. Not affiliated with or endorsed by Larian Studios or Wizards of the Coast.
                Baldur's Gate is a trademark of Wizards of the Coast.
            </p>
            <p>
                Rules researched on{' '}
                <a href={RULES_SOURCE_URL} target="_blank" rel="noopener noreferrer">
                    bg3.wiki
                </a>
                , the community wiki.
            </p>
            <nav aria-label="Footer">
                <ul className="footer-links">
                    <li>
                        <Link to="/privacy">Privacy</Link>
                    </li>
                    <li>
                        <Link to="/donate">Donate</Link>
                    </li>
                    {site.feedbackUrl === null ? null : (
                        <li>
                            <a href={site.feedbackUrl}>Feedback</a>
                        </li>
                    )}
                </ul>
            </nav>
        </footer>
    );
}
