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

    test('the site links to the PayPal page', () => {
        render(<DonatePage site={SITE} />);

        expect(screen.getByRole('link', { name: 'Donate' })).toHaveAttribute('href', 'https://paypal.me/alexxmlad');
    });

    test('"report anything that looks wrong" opens the GitHub issues', () => {
        render(<DonatePage site={{ ...SITE, issuesUrl: 'https://example.org/issues' }} />);

        const link = screen.getByRole('link', { name: 'report anything that looks wrong' });
        expect(link).toHaveAttribute('href', 'https://example.org/issues');
        expect(link).toHaveAttribute('target', '_blank');
    });
});

describe('Privacy', () => {
    test('states what is kept where, and for how long', () => {
        render(<PrivacyPage site={{ ...SITE, logRetentionDays: 9 }} />);

        expect(screen.getByText(/No accounts, no cookies, no ads, and no analytics or tracking/)).toBeInTheDocument();
        for (const section of ['In your browser', 'On the server', 'Logs', 'Donations', 'Questions']) {
            expect(screen.getByRole('heading', { name: section })).toBeInTheDocument();
        }
        expect(screen.getByText(/They're deleted after 9 days/)).toBeInTheDocument();
    });

    test('sends questions to the email address, not to the public issues', () => {
        render(<PrivacyPage site={{ ...SITE, contactEmail: 'help@example.org' }} />);

        expect(screen.getByRole('link', { name: 'help@example.org' })).toHaveAttribute('href', 'mailto:help@example.org');
        expect(screen.getByText(/Issues on GitHub are public, so don't post personal details there\./)).toBeInTheDocument();
    });
});
