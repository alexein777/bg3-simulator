# Current slice

**None in progress.** L4 (public pages) is done (2026-12-06); see
[`history.md`](../roadmap/history.md), entry 36.

## Next: L5 Launch, which needs the product owner first

[`L5-launch.md`](../slices/L5-launch.md) depends on D18
([`decisions.md`](../roadmap/decisions.md)), which is still open. Before
any L5 work, ask the product owner for:
- **D18.1** the name and domain. Then set `SITE.name` in
  `frontend/src/site/config.ts`, and `SITE_URL` in `deploy/.env` (link
  previews need it). Rerun `frontend/scripts/render-art.mjs` only if the
  art should change: the picture has no name in it.
- **D18.2** hosting, **D18.3** the donation link, **D18.4** open source,
  **D18.5** public limits, **D18.6** the feedback channel.

L6 (share links) doesn't depend on D18. If the product owner wants to
wait on D18, L6 can come first: ask which they prefer.

## L4c evidence (2026-12-06)

- Commits: `7d3870a` (teal, D19), `ebc39ab` (link previews, icons,
  version, report credits), `460f358` (Docker build args, smoke test).
- Frontend: typecheck and build pass. All 28 test files pass. Three slow UI
  tests in `BuildSimulator.test.tsx` timed out at 20 s while the WSL VM was
  throttled (Python ran about 35× slow). They passed when rerun with a long
  timeout, in 1.6–6.8 s each.
- Backend: ruff, format and mypy pass; pytest 506 passed, coverage 100%.
- Compose site (`GIT_COMMIT` set): the smoke test passes, including the
  icons served as images. Headless Chromium at 1280 and 390 px:
  - the footer shows "Version 0.1.0 · 50c5086 · built 2026-12-06";
  - the comparison line and swatch are `rgb(50, 175, 181)`, dashed, beside
    the gold run;
  - no console errors.
- Scripts (cleared by a reboot):
  `/tmp/claude-1000/s/785568432515/scratchpad/l4c/pages_check.mjs` and
  `blessed_check.mjs`; libraries in
  `/tmp/claude-1000/s/741683069532/scratchpad/l3/libroot`.

## Open

- `CLAUDE.md` still says to leave teal unused (now superseded by D19), and
  its Docker command doesn't set `GIT_COMMIT`. Editing it needs the product
  owner's approval.
- D18.3 and D18.6 (donation link, feedback channel) stay null in
  `site/config.ts`.
- The Privacy page promises 14-day logs; L5 must enforce that.
- `pyproject.toml` already passes `-q` to pytest: adding another `-q`
  hides the pass count. Run the CLAUDE.md command as written.
