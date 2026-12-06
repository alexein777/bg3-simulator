# L6: Share links

**Status:** planned · **Size:** M · **Depends on:** nothing technically. It's
most useful once the site is public (L5).

## Goal

A player can copy a link that opens the simulator with their build and target
filled in, with nothing stored on the server.

## Why

Players discuss builds by posting them (for example on r/BG3Builds). Today a
build can only be shared as a downloaded HTML report, or not at all: saved
builds live in one browser's `localStorage`. A link is the natural unit of
sharing on a public site.

## Scope

- **In:**
  - encoding a build and target into the URL;
  - opening such a link;
  - a "Copy link" button;
  - the link in the report.
- **Out:** short links or server-side storage (they'd need a database; not
  needed while links stay short).

## Design

- **What's in a link:**
  - `{ v: STORAGE_VERSION, build, scenario }` as JSON;
  - compressed with the browser's built-in `CompressionStream('deflate-raw')`,
    so no new dependency;
  - base64url-encoded, in the URL fragment: `#b=…`. A fragment isn't sent to
    the server, so builds never appear in server logs;
  - run settings (turns, seed) aren't shared; the reader's own apply.
- **Opening a link:**
  - decode, decompress and parse with the existing validators (`parseBuild`,
    `parseScenario` in `storage.ts`), so a hand-edited or truncated link is
    rejected with a clear message;
  - the current build is kept, not overwritten: "Load the shared build
    *Name*? Your current build will be saved under its name first." Then the
    fragment is cleared, so a reload doesn't ask again.
- **Copy link:** a button next to "Save build" copies the link and confirms.
- **Report:** the downloaded report includes the build's link.
- **Size:**
  - a build's JSON is about 1–3 KB; compressed and encoded, about 0.5–1.5 KB;
  - links stay under 2,000 characters, which every major site and browser
    accepts;
  - a test pins the largest realistic build's length.

## Acceptance criteria

1. Every example build, and a build with every feature used, round-trips:
   link to build, equal to the original.
2. Malformed, truncated and old-version links show a message and change
   nothing.
3. Opening a link saves the current build first, then loads the shared one;
   declining changes nothing.
4. The largest realistic build's link is under 2,000 characters.
5. UI tests for copy and open; real Chrome: copying a link, opening it in a
   new profile, and getting the same results with the same seed.
