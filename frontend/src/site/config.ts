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

/** What the site is, in a few words: the home page's title and link previews. */
export const SITE_TAGLINE = "Damage per turn for Baldur's Gate 3 builds";

/** One sentence for search results and link previews. */
export const SITE_DESCRIPTION =
    "A free damage calculator for Baldur's Gate 3 builds: plan a turn, roll it thousands of times, " +
    'and compare builds against any armour class. Unofficial fan project.';

/** On every page and in the downloaded report. */
export const DISCLAIMER =
    'Unofficial fan project. Not affiliated with or endorsed by Larian Studios or Wizards of the Coast. ' +
    "Baldur's Gate is a trademark of Wizards of the Coast.";
