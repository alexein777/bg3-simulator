import { useEffect, useRef, useState, type FocusEvent, type ReactNode } from 'react';

export type Slide = {
    id: string;
    /** Names the slide for screen readers and its dot button. */
    label: string;
    content: ReactNode;
};

type CarouselProps = {
    /** Names the whole carousel, e.g. "Example builds". */
    label: string;
    slides: readonly Slide[];
    intervalMs?: number;
};

function prefersReducedMotion(): boolean {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/**
 * Slides that advance on a timer, after the WAI-ARIA carousel pattern:
 * - rotation stops while the pointer is over the carousel;
 * - moving focus into it pauses it, as if Pause were pressed, and only Play
 *   starts it again;
 * - it never rotates for visitors who ask for reduced motion (WCAG 2.2.2).
 * Previous, Next and the dots always work. While stopped, slide changes are
 * announced.
 */
export function Carousel({ label, slides, intervalMs = 7000 }: CarouselProps) {
    const [index, setIndex] = useState(0);
    const [paused, setPaused] = useState(false);
    const [hovered, setHovered] = useState(false);
    const [reducedMotion] = useState(prefersReducedMotion);
    const pauseButton = useRef<HTMLButtonElement>(null);

    const count = slides.length;
    const rotating = count > 1 && !reducedMotion && !paused && !hovered;

    useEffect(() => {
        if (!rotating) {
            return undefined;
        }
        const timer = window.setTimeout(() => setIndex((current) => (current + 1) % count), intervalMs);
        return () => window.clearTimeout(timer);
    }, [rotating, index, count, intervalMs]);

    if (count === 0) {
        return null;
    }
    const show = (next: number) => setIndex(((next % count) + count) % count);
    // The Pause/Play button is exempt, or pressing Play would pause it again.
    const enterFocus = (event: FocusEvent<HTMLElement>) => {
        if (event.target !== pauseButton.current) {
            setPaused(true);
        }
    };

    return (
        <section
            className="carousel"
            aria-roledescription="carousel"
            aria-label={label}
            onPointerEnter={() => setHovered(true)}
            onPointerLeave={() => setHovered(false)}
            onFocus={enterFocus}
        >
            <div className="carousel-slides" aria-live={rotating ? 'off' : 'polite'}>
                {slides.map((slide, position) => (
                    <div
                        key={slide.id}
                        className="carousel-slide"
                        role="group"
                        aria-roledescription="slide"
                        aria-label={`${position + 1} of ${count}: ${slide.label}`}
                        hidden={position !== index}
                    >
                        {slide.content}
                    </div>
                ))}
            </div>
            {count > 1 ? (
                <div className="carousel-controls">
                    <button type="button" className="carousel-arrow" onClick={() => show(index - 1)}>
                        <span aria-hidden="true">‹</span>
                        <span className="visually-hidden">Previous slide</span>
                    </button>
                    <div className="carousel-dots">
                        {slides.map((slide, position) => (
                            <button
                                key={slide.id}
                                type="button"
                                className="carousel-dot"
                                aria-label={`Show ${slide.label}`}
                                aria-current={position === index ? 'true' : undefined}
                                onClick={() => show(position)}
                            />
                        ))}
                    </div>
                    <button type="button" className="carousel-arrow" onClick={() => show(index + 1)}>
                        <span aria-hidden="true">›</span>
                        <span className="visually-hidden">Next slide</span>
                    </button>
                    {reducedMotion ? null : (
                        <button
                            ref={pauseButton}
                            type="button"
                            className="carousel-pause"
                            onClick={() => setPaused(!paused)}
                        >
                            {paused ? 'Play' : 'Pause'}
                        </button>
                    )}
                </div>
            ) : null}
        </section>
    );
}
