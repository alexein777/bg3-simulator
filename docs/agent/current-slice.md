# Current slice

**U2: Saved builds** (fixes #16)

**Status:** `verified` (2026-11-08). The commits follow this file.

**Goal:** the page keeps your work across reloads, and you can save, load and
delete named builds.

## Behavior

- **Autosave.** The editor's build, the target (AC and ally), the run
  settings, and the pinned A's build are written to `localStorage` on every
  change, and restored on load.
  - Results aren't stored; they're re-runnable.
  - A restored A has no run yet, so it runs with the next run.
- **Named builds.** A "Your builds" row sits under the examples:
  - **Save build** saves the current build under its character name, after a
    confirm if that replaces a saved one; it's disabled while the name is
    blank;
  - a chip loads a build, and is highlighted while the editor matches it;
  - × deletes, after a confirm.
- **Untrusted input.** Stored JSON is validated: its version and structure,
  plus every value the UI could choke on (weapon ids, ranges, enums, unique
  attack ids).
  - A field missing from an older save gets its default value, so adding
    fields later won't lose builds.
  - Any other change needs a version bump and a migration.
- **Unreadable data.** Data that can't be read is never lost silently. The raw
  text is copied to `bg3-simulator.unreadable`, and a notice says what
  happened. The rest is recovered: valid saved builds are kept, and invalid
  parts fall back to defaults.
- **Save errors** (quota exceeded, storage disabled) show a notice. The app
  keeps working.

## Acceptance criteria

1. A reload restores the build, the target, the settings, the pinned A and
   the saved builds (component test with a real jsdom `localStorage`).
2. Save, replace (confirm), load and delete (confirm) work. Save is disabled
   for a blank name.
3. Parser unit tests cover:
   - a round trip;
   - missing fields getting defaults;
   - each kind of invalid value rejected;
   - bad JSON or a wrong version leading to a backup plus a notice;
   - partial recovery.
4. A failed write shows a notice.
5. vitest, tsc and build are green. The screenshots look right at 390 px and
   1280 px.

## Planned file areas

- `features/build/rules.ts` and `model.ts`: the allowed value lists, moved out
  of the components (enchantments, extra damage dice and types, crit
  thresholds, attacks per action, fighting styles).
- `features/build/storage.ts` (new): the parsers, read and serialize, the
  saved-builds transitions, and the storage I/O.
- `components/SavedBuilds.tsx` (new), `BuildSimulator.tsx`,
  `EquipmentPanel.tsx` and `CharacterPanel.tsx` (they import the shared
  lists).
- `src/test/setup.ts`: clear `localStorage` after each test.

## Acceptance evidence (2026-11-08)

1. **Tests:** vitest 201 tests, 14 files.
   - `storage.test.ts` (29):
     - round trip, and defaults for missing fields;
     - 16 kinds of invalid value rejected;
     - bad JSON, the wrong version, partial recovery, and skipped saved
       builds;
     - backup and notice; a failing storage; the saved-builds transitions.
   - `SavedBuilds.test.tsx` (6).
   - Four `BuildSimulator` reload tests: full restore, load and delete,
     unreadable data, and a refused save.
2. **Gates:** `tsc -b` clean; `vite build` OK.
3. **Real browser** (Windows Chrome headless, one throwaway profile):
   - session 1 saved two builds and set AC 17;
   - session 2 only loaded the page, and showed the Fighter build, AC 17,
     both saved builds with the current one marked, and "Saved";
   - at 390 px, 0 overflowing elements.

## Open points (minor)

- Two open tabs both autosave, so the last change wins.
- A restored A has no result until the next run, which reruns it.
- The character name input now holds at most 60 characters, the same limit
  as the stored data.

## Immediate next action

Choose the next slice with the product owner: the backlog, or D12 (explain
Monte Carlo noise first).
