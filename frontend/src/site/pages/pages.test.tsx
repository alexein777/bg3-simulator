import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import { SITE } from '../config';
import { DonatePage } from './DonatePage';
import { PrivacyPage } from './PrivacyPage';

describe('Donate', () => {
    test('until the donation link is decided, says donations are not open, with no link', () => {
        render(<DonatePage site={{ ...SITE, donateUrl: null }} />);

        expect(screen.getByText("Donations aren't open yet. They will be when the site launches.")).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: 'Donate' })).not.toBeInTheDocument();
    });

    test('once set, links to it in a new tab', () => {
        render(<DonatePage site={{ ...SITE, donateUrl: 'https://ko-fi.com/example' }} />);

        const link = screen.getByRole('link', { name: 'Donate' });
        expect(link).toHaveAttribute('href', 'https://ko-fi.com/example');
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAttribute('rel', 'noopener noreferrer');
        expect(screen.queryByText(/aren't open yet/)).not.toBeInTheDocument();
    });

    test('links "report anything that looks wrong" once feedback is set', () => {
        const { rerender } = render(<DonatePage site={SITE} />);
        expect(screen.getByText(/report anything that looks wrong\./)).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: 'report anything that looks wrong' })).not.toBeInTheDocument();

        rerender(<DonatePage site={{ ...SITE, feedbackUrl: 'mailto:help@example.org' }} />);

        expect(screen.getByRole('link', { name: 'report anything that looks wrong' })).toHaveAttribute(
            'href',
            'mailto:help@example.org',
        );
    });
});

describe('Privacy', () => {
    test('states what is kept where, and for how long', () => {
        render(<PrivacyPage site={{ ...SITE, logRetentionDays: 9 }} />);

        expect(screen.getByText(/No accounts, no cookies, no ads, and no analytics or tracking/)).toBeInTheDocument();
        for (const section of ['In your browser', 'On the server', 'Logs', 'Donations']) {
            expect(screen.getByRole('heading', { name: section })).toBeInTheDocument();
        }
        expect(screen.getByText(/They're deleted after 9 days/)).toBeInTheDocument();
        expect(screen.queryByRole('heading', { name: 'Questions' })).not.toBeInTheDocument();
    });

    test('points questions to the feedback channel once it is set', () => {
        render(<PrivacyPage site={{ ...SITE, feedbackUrl: 'https://example.org/feedback' }} />);

        expect(screen.getByRole('link', { name: 'feedback page' })).toHaveAttribute('href', 'https://example.org/feedback');
    });
});
