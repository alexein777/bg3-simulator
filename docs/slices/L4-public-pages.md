# L4: Public pages

**Status:** done (2026-12-06): L4a `8bb369b`, L4b `bff24e5`, L4c `7d3870a`, `ebc39ab`, `460f358` · **Size:** M, in three parts · **Depends on:**
D18.1 (name), D18.3 (donation link) and D18.6 (feedback channel) for the
final text. It can be built with placeholders first.

## Revised plan (2026-12-06)

The product owner's design: a **Welcome** page (what the site is, that it's
unofficial, and a rotating carousel to make it lively), a **Guide** (how to
build a turn, read the statistics, and a worked example: a dual-wielding
Thief Rogue 4 against a Goblin Camp goblin), the **Simulator**, and a
**Donate** page. That replaces the About dialog below. The rest of the design
(footer, privacy, previews, status wording, report) stands.

**Corrections and additions** (the agent's):
- **The goblin's AC is 13, not 16.** bg3.wiki lists the Shattered Sanctum's
  goblin warriors (Nrog, Trinzas, Plig, Druk) at AC 13 on Balanced; Druk has
  15 on Tactician and Honour. The guide uses 13, which also teaches changing
  the target.
- **The carousel shows real results, not game art** (criterion 5 below:
  screenshots and art belong to Larian). Each slide is an example build:
  - its damage per turn against AC 16 and its damage-vs-AC chart, from the
    real engine;
  - a "Try this build" button.

  The carousel pauses on hover, on focus and with its pause button, and
  doesn't rotate for visitors who ask for reduced motion.
- **A Privacy page**, linked from the footer, and a not-found page.
- **The simulator keeps its results across pages**, so a player can read the
  Guide and come back to the same results.
- **Routing without a new dependency:** five paths and the History API
  (`site/router.tsx`). Caddy already serves the app for any path (L3).

**The three parts:**

| Part | Delivers |
|---|---|
| **L4a Site shell** | routes, header navigation, footer (disclaimer, rules credit, links), Welcome with the carousel, Donate, Privacy, not found, the server-status wording, examples opened from links (`/simulator?example=…`) |
| **L4b Guide** | building a turn, reading every statistic and the chart, comparing builds, what is and isn't modeled, the worked example (Thief Rogue 4 vs a goblin warrior, AC 13), with a button that opens it |
| **L4c Polish** | link previews (title, description, Open Graph, favicon, social image), the version stamp, the disclaimer in the downloaded report |

**L4a acceptance criteria:**
1. `/`, `/simulator`, `/donate` and `/privacy` each show their page, with its
   own title. Any other path shows "not found", with links back. The
   navigation marks the current page. Back and forward work.
2. The footer is on every page: the disclaimer, the rules credit, and links
   to Privacy, Donate and Feedback. Feedback shows only once its channel is
   set.
3. **The carousel:**
   - it rotates on a timer and stops while paused, hovered or focused, and
     for reduced motion;
   - previous, next and the dots work;
   - its numbers come from the real engine. A backend test reruns each
     slide's run and checks the stored average.
4. "Try this build" opens the simulator with that build and the default
   target. Results survive a trip to another page.
5. Donate shows the donation link once it's set, and a "not yet" note until
   then. Neither D18.3 nor D18.6 is guessed: both live in `site/config.ts`.
6. The server status reads "Simulator online", or, when unreachable, "The
   simulator server isn't reachable right now. Your build is safe in this
   browser.", with a retry.
7. Real Chrome at desktop width and at 390 px: every page reads well, with
   no console errors.
8. No game art or other copyrighted assets.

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
