# L4: Public pages

**Status:** planned · **Size:** S–M · **Depends on:** D18.1 (name), D18.3
(donation link) and D18.6 (feedback channel) for the final text. It can be
built with placeholders first.

## Goal

A first-time visitor understands:
- what the simulator does and what it doesn't model;
- that it's an unofficial fan project;
- where the rules come from;
- how to give feedback or donate.

Shared links show a proper preview.

## Why

The app was built for its author. A stranger lands on a dense build editor
with no explanation, no disclaimer, no credit to bg3.wiki, and status text
like "Backend connected". The rules and their limits are documented, but
only in [`docs/rules/mechanics.md`](../rules/mechanics.md), which visitors
won't see.

## Scope

- **In:**
  - a footer on every view;
  - an About view;
  - a privacy note;
  - link-preview metadata and a favicon;
  - visitor-facing wording for the server status;
  - a version stamp.
- **Out:**
  - accounts and analytics (none planned);
  - share links (L6).

## Design

- **Footer:**
  - "Unofficial fan project. Not affiliated with Larian Studios or Wizards of
    the Coast. Baldur's Gate is a trademark of Wizards of the Coast.";
  - "Rules researched on bg3.wiki" (linked), and the BG3 patch the rules
    follow;
  - **About**, **Feedback**, **Donate** links;
  - the version: app version, short commit and build date, injected by Vite
    at build time.
- **About** (a dialog, or a second view; the app has no router today, so a
  dialog unless the text proves too long):
  - what it is: a Monte Carlo damage-per-turn simulator, and how to read the
    average, the ± margin, the seed and the chart;
  - what's modeled, as a short summary of `mechanics.md`;
  - what isn't, from that file's "Not modeled" rows: positioning, surfaces,
    Wet, multiple targets, spell slots over a rest, and so on;
  - how to compare builds (Pin as A);
  - privacy: no accounts and no cookies; builds stay in the browser
    (`localStorage`); the server keeps requests and IP addresses in its logs
    for N days for rate limiting (L1) and debugging, and nothing else.
- **Link previews** (`index.html`):
  - `<title>` and `meta description`;
  - Open Graph and Twitter tags;
  - a favicon and a social image. Original artwork, no game assets.
- **Server status:**
  - "Backend connected" becomes "Simulator online";
  - "Backend unreachable: …" becomes "The simulator server isn't reachable
    right now. Your build is safe in this browser.", with a retry.
- **Report:** the downloaded report gets the same disclaimer and rules
  credit in its About section.

## Acceptance criteria

1. **UI tests:**
   - the footer's disclaimer, its links and the version show;
   - About opens and closes, and has the modeled, not-modeled and privacy
     parts;
   - the offline status text.
2. The built `index.html` has the title, description, Open Graph tags and
   favicon (a build-output test).
3. The report test checks the disclaimer.
4. Real Chrome at desktop and 390 px: the footer and About read well; a link
   preview renders (with a preview checker, once deployed).
5. No game art or other copyrighted assets are added.

## Open questions

- **D18.1:** the name shown on the site.
- **D18.3:** the donation URL.
- **D18.6:** the feedback channel.
- How long server logs are kept. The recommendation is 14 days.
