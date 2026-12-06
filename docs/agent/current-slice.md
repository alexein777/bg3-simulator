# Current slice

**C1: CI**

**Status:** `verified` (2026-12-06), apart from the first GitHub run. The
commit follows this file.

The plan and evidence are in [`docs/slices/C1-ci.md`](../slices/C1-ci.md).

Product owner, 2026-12-06: "what about a simple CI with automated tests, ruff
lint + format checks, and mypy type checks? Then I'd push everything to
github".

## Before the push (checked 2026-12-06)

- **No junk tracked:** no virtualenv (`env/`, `.venv/`), `node_modules` or
  `dist` (`git ls-files`).
- **Size:** the largest tracked file is the notebook (1.7 MB), then
  `uv.lock` (0.7 MB).
- **Secrets:** a scan for keys, tokens and passwords found none.
- **Remote:** `origin` is `alexein777/bg3-simulator` on GitHub. The product owner renamed `master` to `main` and pushed on 2026-12-06. The repository is private, so the agent can't see the CI run (the public API returns Not Found).
- **Commit email:** every commit carries the author's email address. If the
  repository is public, it becomes visible in the history. GitHub's noreply
  address avoids that for future commits; changing past commits would
  rewrite history (a hard stop, only on request).

## Immediate next action

The product owner confirms the first CI run is green, under the repository's Actions tab. `LICENSE` (MIT) was added after the first push and goes out with the next one. Then the product owner's
pick: L1 (request limits), or a rules batch (non-magical resistance,
advantage sources that cancel, crit-immune targets).
