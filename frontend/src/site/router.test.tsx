import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';

import { Link, navigate, useLocation } from './router';

function Where() {
    const location = useLocation();
    return (
        <p>
            {location.path} {location.params.get('example') ?? '-'} key={location.key}
        </p>
    );
}

/**
 * Click `link` and say whether the app handled it (prevented the browser's
 * own navigation). Then stop jsdom following it, which it can't do anyway.
 */
function clickHandled(link: HTMLElement, init: MouseEventInit = {}): boolean {
    let handled = false;
    const record = (event: Event) => {
        handled = event.defaultPrevented;
        event.preventDefault();
    };
    window.addEventListener('click', record);
    fireEvent.click(link, init);
    window.removeEventListener('click', record);
    return handled;
}

beforeEach(() => {
    vi.stubGlobal('scrollTo', vi.fn());
    window.history.replaceState(null, '', '/');
});

test('navigate adds a history entry, scrolls to the top, and re-renders', () => {
    render(<Where />);
    const length = window.history.length;

    act(() => navigate('/simulator?example=thief-rogue-4'));

    expect(screen.getByText(/^\/simulator thief-rogue-4/)).toBeInTheDocument();
    expect(window.history.length).toBe(length + 1);
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
});

test('replace swaps the entry and keeps the scroll position', () => {
    render(<Where />);
    const length = window.history.length;

    act(() => navigate('/donate', { replace: true }));

    expect(screen.getByText(/^\/donate -/)).toBeInTheDocument();
    expect(window.history.length).toBe(length);
    expect(window.scrollTo).not.toHaveBeenCalled();
});

test('every navigation has a new key, even to the same address', () => {
    render(<Where />);
    act(() => navigate('/simulator'));
    const first = screen.getByText(/key=/).textContent;

    act(() => navigate('/simulator'));

    expect(screen.getByText(/key=/).textContent).not.toBe(first);
});

test('back and forward re-render with the address they land on', () => {
    render(<Where />);
    act(() => navigate('/privacy'));

    act(() => {
        window.history.replaceState(null, '', '/');
        window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(screen.getByText(/^\/ -/)).toBeInTheDocument();
});

test('a plain click on a Link navigates without reloading', () => {
    render(
        <>
            <Link to="/donate">Donate</Link>
            <Where />
        </>,
    );

    expect(clickHandled(screen.getByRole('link', { name: 'Donate' }))).toBe(true);
    expect(screen.getByText(/^\/donate/)).toBeInTheDocument();
});

test('a click with a modifier key is left to the browser (e.g. a new tab)', () => {
    render(
        <>
            <Link to="/donate">Donate</Link>
            <Where />
        </>,
    );

    expect(clickHandled(screen.getByRole('link', { name: 'Donate' }), { ctrlKey: true })).toBe(false);
    expect(screen.getByText(/^\/ -/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Donate' })).toHaveAttribute('href', '/donate');
});
