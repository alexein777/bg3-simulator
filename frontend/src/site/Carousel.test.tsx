import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { Carousel, type Slide } from './Carousel';

const SLIDES: Slide[] = [
    { id: 'a', label: 'Rogue', content: <p>Rogue slide</p> },
    { id: 'b', label: 'Fighter', content: <p>Fighter slide</p> },
    { id: 'c', label: 'Warlock', content: <p>Warlock slide</p> },
];

function shown(): string {
    const slides = screen.getAllByRole('group', { hidden: true });
    const visible = slides.filter((slide) => !slide.hidden);
    expect(visible).toHaveLength(1);
    return visible[0].getAttribute('aria-label') ?? '';
}

function stubReducedMotion(reduce: boolean) {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduce && query.includes('reduce') }));
}

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

test('shows one slide at a time and advances on a timer, wrapping around', () => {
    render(<Carousel label="Example builds" slides={SLIDES} intervalMs={5000} />);

    expect(screen.getByRole('region', { name: 'Example builds' })).toHaveAttribute('aria-roledescription', 'carousel');
    expect(shown()).toBe('1 of 3: Rogue');
    wait(4999);
    expect(shown()).toBe('1 of 3: Rogue');
    wait(1);
    expect(shown()).toBe('2 of 3: Fighter');
    wait(5000);
    wait(5000);
    expect(shown()).toBe('1 of 3: Rogue');
});

test('previous, next and the dots move between slides', () => {
    render(<Carousel label="Example builds" slides={SLIDES} />);

    fireEvent.click(screen.getByRole('button', { name: 'Previous slide' }));
    expect(shown()).toBe('3 of 3: Warlock');
    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }));
    expect(shown()).toBe('1 of 3: Rogue');
    fireEvent.click(screen.getByRole('button', { name: 'Show Fighter' }));
    expect(shown()).toBe('2 of 3: Fighter');
    expect(screen.getByRole('button', { name: 'Show Fighter' })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('button', { name: 'Show Rogue' })).not.toHaveAttribute('aria-current');
});

test('hovering stops the rotation until the pointer leaves', () => {
    render(<Carousel label="Example builds" slides={SLIDES} intervalMs={5000} />);
    const carousel = screen.getByRole('region', { name: 'Example builds' });

    fireEvent.pointerEnter(carousel);
    wait(20_000);
    expect(shown()).toBe('1 of 3: Rogue');

    fireEvent.pointerLeave(carousel);
    wait(5000);
    expect(shown()).toBe('2 of 3: Fighter');
});

test('Pause stops the rotation, Play starts it again, and changes are announced while stopped', () => {
    render(<Carousel label="Example builds" slides={SLIDES} intervalMs={5000} />);
    const slides = screen.getByText('Rogue slide').closest('.carousel-slides');
    expect(slides).toHaveAttribute('aria-live', 'off');

    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    wait(20_000);
    expect(shown()).toBe('1 of 3: Rogue');
    expect(slides).toHaveAttribute('aria-live', 'polite');

    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    wait(5000);
    expect(shown()).toBe('2 of 3: Fighter');
});

test('moving focus into the carousel pauses it, as Pause would', () => {
    render(<Carousel label="Example builds" slides={SLIDES} intervalMs={5000} />);

    fireEvent.focus(screen.getByRole('button', { name: 'Next slide' }));
    wait(20_000);

    expect(shown()).toBe('1 of 3: Rogue');
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
});

test('focusing Pause or Play itself does not pause it', () => {
    render(<Carousel label="Example builds" slides={SLIDES} intervalMs={5000} />);

    fireEvent.focus(screen.getByRole('button', { name: 'Pause' }));
    wait(5000);

    expect(shown()).toBe('2 of 3: Fighter');
});

test('never rotates for visitors who ask for reduced motion, and has no Pause', () => {
    stubReducedMotion(true);
    render(<Carousel label="Example builds" slides={SLIDES} intervalMs={5000} />);

    wait(60_000);

    expect(shown()).toBe('1 of 3: Rogue');
    expect(screen.queryByRole('button', { name: 'Pause' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }));
    expect(shown()).toBe('2 of 3: Fighter');
});

test('a single slide has no controls and no timer', () => {
    render(<Carousel label="Example builds" slides={SLIDES.slice(0, 1)} intervalMs={5000} />);

    wait(20_000);

    expect(shown()).toBe('1 of 1: Rogue');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
});
