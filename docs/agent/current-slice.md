# Current slice

**L4c: Polish** (the last of L4's three parts; L4a and L4b are done)

**Status:** `planned` (2026-12-06). The plan is in
[`docs/slices/L4-public-pages.md`](../slices/L4-public-pages.md): "Revised
plan" (the L4c row), then "Design" and "Acceptance criteria", which still
describe the previews, the version and the report.

## Done before this part

- **L4a, site shell** (`8bb369b`, `2d69e41`, `95933e6`): routes, header and
  footer, Welcome with the carousel, Donate, Privacy, not found, example
  links (`/simulator?example=…&ac=…`).
- **L4b, Guide** (`bff24e5`, 2026-12-06):
  - `site/pages/GuidePage.tsx` at `/guide`: a table of contents, then 8
    sections (ids `build`, `turn`, `target`, `run`, `results`, `compare`,
    `example`, `limits`);
  - the worked example (Thief Rogue 4 vs AC 13) shows the stored run
    (`GUIDE_EXAMPLE` in `site/showcase.tsx`) with the simulator's
    `Headline`, `StatGrid` and `DamageBreakdown`;
  - navigation Guide · Simulator · Donate, and "Read the guide" on Welcome;
  - tests: `site/pages/GuidePage.test.tsx`, plus `App.test.tsx`.
  - Evidence: frontend typecheck, 508 tests and the build pass; backend
    ruff, format, mypy and pytest pass (100% coverage). Headless Chromium on
    the compose site at 1280 and 390 px: every page renders, with no console
    errors and no sideways scroll. A contents link scrolls to its section
    and stays on `/guide`. "Open this example" opens the Rogue at AC 13. The
    script is `/tmp/claude-1000/s/785568432515/scratchpad/l4b/pages_check.mjs`;
    a reboot clears it.

## Next steps (L4c)

1. Check the plan against the code. Then state L4c's acceptance criteria
   here:
   - **Link previews** in `frontend/index.html`: title, description, Open
     Graph and Twitter tags, a favicon and a social image. Original artwork
     only;
   - **the version** in the footer: app version, short commit and build date,
     injected by Vite at build time;
   - **the report:** the downloaded report's About section gets the
     disclaimer and the rules credit.
2. Tests: a build-output test for `index.html`'s tags, a footer test for the
   version, and a report test for the disclaimer.
3. Chromium check, then docs. With L4 done: `history.md` gets the entry, and
   the roadmap marks L4 done.

## Open

- **D18.1 (name and domain):** `og:url` and `og:image` need the site's
  absolute address, so they wait for the domain. Ask the product owner
  before guessing, or leave them out until L5.
- D18.3 and D18.6 (donation link, feedback channel) stay null in
  `site/config.ts`.
- The Privacy page promises 14-day logs; L5 must enforce that.
