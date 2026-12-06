# Current slice

**L4a: Site shell** (first of L4's three parts)

**Status:** `verified` (2026-12-06), except the screenshots' visual review (see Open). The plan, with the product owner's
page design, the agent's corrections and the acceptance criteria, is in
[`docs/slices/L4-public-pages.md`](../slices/L4-public-pages.md), "Revised
plan".

Product owner, 2026-12-06: "Let's go to L4. … first page should be a welcome
page … a carousel of some images … a guide page … the actual simulation
page. Finally, a donate page."

## Design notes

- **`site/router.tsx`:** `useLocation` (`useSyncExternalStore` over
  `popstate` and its own navigations), `navigate`, and `Link`. Plain clicks
  are intercepted; modifier clicks open as normal links. Each navigation
  gets a `key`, so opening the same example twice applies it twice.
- **`App.tsx`:**
  - picks the page and sets `document.title`;
  - mounts the simulator on the first visit to `/simulator` and keeps it
    mounted (hidden) afterwards, so results survive;
  - `?example=<preset id>` loads that preset's build with the default
    scenario, then is removed from the address.
- **`site/config.ts`:** the site name, `donateUrl` and `feedbackUrl` (null
  until D18.3 and D18.6), and the log retention.
- **The carousel's data:**
  - `scripts/showcase.py` runs each example's fixture through the API
    (`TestClient`, no server) and writes
    `frontend/src/site/showcase.json`;
  - `tests/api/test_showcase.py` reruns each stored run and compares its
    average;
  - a frontend test checks each stored request equals its preset compiled
    with the default scenario.
- **Champion Fighter 4** gets a request fixture like the other two
  examples.

## Acceptance evidence (2026-12-06)

1. **Routes:**
   - `App.test.tsx` (16 tests): each path's page and title; not found; the
     current-page marker; focus moves to the content.
   - Caddy serves all five paths (200).
2. **Footer:** on every page (tested); Feedback only once set.
3. **Carousel:**
   - `Carousel.test.tsx` (8 tests): the timer and wrap-around; hover,
     focus, Pause and Play; the dots; reduced motion;
   - in Chromium it moved from slide 1 to 2 after 7 s;
   - `test_showcase.py` (7 tests) fails when a stored average is off by
     0.01 (checked), and passes again once restored.
4. **Examples and keep-alive:**
   - "Try this build" opens the example and resets the target to AC 16, in
     jsdom and in Chromium;
   - an unknown example is ignored;
   - results survive a visit to Donate (tested).
5. **Donate and Privacy:** both configurations tested (`pages.test.tsx`).
6. **Status:** the new wording and Try again (`ApiStatus.test.tsx`).
7. **Chromium at 1280 and 390 px:** all five pages load, with no sideways
   scrolling, console errors or CSP violations. Screenshots are in the
   scratchpad, not yet reviewed by eye.
8. **No game art:** the slides are the app's own charts.

**Gates:**
- frontend: typecheck, 491 tests, build;
- backend (locked env): ruff, format, mypy (111 files), 500 tests at 100%;
- the compose site rebuilt; the smoke test passes.

## Open

- **Visual review:** look at the desktop and phone screenshots (or the
  live site) before calling L4a done.
- **D18.3 and D18.6** (donation link, feedback channel): `site/config.ts`,
  still null.
- **Log retention:** the Privacy page promises 14 days. L5 must enforce
  it; Docker's rotation is by size.
- **The bundle** is 243 KB (78 KB gzipped), simulator included. Lazy-load
  it if the Welcome page feels slow.

## Immediate next action

Review the screenshots, then L4b (the Guide, with the goblin warrior at AC
13).
