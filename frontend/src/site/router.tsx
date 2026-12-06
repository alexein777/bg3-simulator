// A small History API router: the site has a handful of fixed paths, so a
// routing library would add more than it saves. Caddy (and Vite's dev server)
// serve the app for any path, so every route can be opened directly.
import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from 'react';

export type SiteLocation = {
    path: string;
    /** Query parameters, e.g. `?example=thief-rogue-4`. */
    params: URLSearchParams;
    /** Changes on every navigation, even to the same address. */
    key: number;
};

const NAVIGATE_EVENT = 'site:navigate';
let navigations = 0;
let cached: { href: string; key: number; location: SiteLocation } | null = null;

function snapshot(): SiteLocation {
    const href = window.location.pathname + window.location.search;
    if (cached === null || cached.href !== href || cached.key !== navigations) {
        cached = {
            href,
            key: navigations,
            location: {
                path: window.location.pathname,
                params: new URLSearchParams(window.location.search),
                key: navigations,
            },
        };
    }
    return cached.location;
}

/** Back and forward count as navigations too; one listener for the page. */
function onPopState() {
    navigations += 1;
    window.dispatchEvent(new Event(NAVIGATE_EVENT));
}
let listeningForPopState = false;

function subscribe(onChange: () => void): () => void {
    if (!listeningForPopState) {
        window.addEventListener('popstate', onPopState);
        listeningForPopState = true;
    }
    window.addEventListener(NAVIGATE_EVENT, onChange);
    return () => window.removeEventListener(NAVIGATE_EVENT, onChange);
}

/** The current path and query; re-renders on every navigation. */
export function useLocation(): SiteLocation {
    return useSyncExternalStore(subscribe, snapshot);
}

/**
 * Go to `to` (a path with an optional query) without reloading the page.
 * A new page starts at the top; `replace` swaps the current history entry
 * instead of adding one, and keeps the scroll position. (Back and forward are
 * the browser's, which restores the scroll position itself.)
 */
export function navigate(to: string, { replace = false }: { replace?: boolean } = {}): void {
    if (replace) {
        window.history.replaceState(null, '', to);
    } else {
        window.history.pushState(null, '', to);
        window.scrollTo(0, 0);
    }
    navigations += 1;
    window.dispatchEvent(new Event(NAVIGATE_EVENT));
}

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { to: string };

/**
 * An in-site link. A plain click navigates without a reload; a click with a
 * modifier key, or with another button, does what the browser normally does
 * (for example, open the page in a new tab).
 */
export function Link({ to, onClick, ...anchorProps }: LinkProps) {
    function handleClick(event: MouseEvent<HTMLAnchorElement>) {
        onClick?.(event);
        const plain = event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
        if (event.defaultPrevented || !plain || anchorProps.target === '_blank') {
            return;
        }
        event.preventDefault();
        navigate(to);
    }
    return <a href={to} onClick={handleClick} {...anchorProps} />;
}
