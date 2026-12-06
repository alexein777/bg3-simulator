// Everything about the public site that the product owner decides (roadmap
// D18), in one place. `null` means not decided yet: the pages then say so
// rather than guess.

export type SiteConfig = {
    /** The name shown in the header and page titles (D18.1). */
    name: string;
    /** Where the Donate page sends people (D18.3), e.g. a Ko-fi or PayPal.me page. */
    donateUrl: string | null;
    /** Where players report bugs or ideas (D18.6): a web page or a `mailto:` link. */
    feedbackUrl: string | null;
    /** How long the server keeps its request logs, as the Privacy page states. */
    logRetentionDays: number;
};

export const SITE: SiteConfig = {
    name: 'BG3 Simulator',
    donateUrl: null,
    feedbackUrl: null,
    logRetentionDays: 14,
};

export const RULES_SOURCE_URL = 'https://bg3.wiki/';
