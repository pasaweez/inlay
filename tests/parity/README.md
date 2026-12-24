# Parity tests

One suite for the old app (`index.html`) and for the React app that will replace it.

## What it proves

A **reference** and a **candidate** run side by side, in the same job and the same browser. The
reference is always the old app. The candidate is the new app, or the old app when there is no new app
yet. No stored image is used.

| Tests | Run on | Check |
|---|---|---|
| `parity-export.spec.ts` | both | exported pixels, JPG bytes, project state; a project and a template file move from the reference to the candidate |
| `parity-screens.spec.ts` | both | screenshots of the tabs, tools, dialogs, and menus, on a desktop and a phone size, light and dark |
| `parity-clamp.spec.ts` | both | the old app clamps a photo while it draws: in a layout change with motion on, and in the sheet strip |
| Other `*.spec.ts` | candidate | behavior |
| `known-bugs.spec.ts` | reference | what the old app does wrong today; **not** a requirement for the new app |

Pixels must be equal. The old app gives no difference against itself, so there is no tolerance.

Chromium runs everything. Firefox and WebKit run the tests marked `@cross-browser`.

## Run

From the repository root, with Node 24 and pnpm:

```sh
pnpm install
pnpm --filter @inlay/parity install-browsers   # into tests/parity/browsers/
pnpm test                                      # first run downloads the CDN files
pnpm --filter @inlay/parity test:repeat        # 6 runs in a row
pnpm --filter @inlay/parity test:mutations     # 21 deliberate breaks, each must fail
```

The CDN files are checked against `cdn-files.json`. Nothing else may be loaded from the network.
The report with reference, candidate, and difference images is in `playwright-report/`.

## How the new app plugs in

```sh
INLAY_NEW_URL=http://localhost:4173/ pnpm test
```

The new app must:

1. Give its controls the same roles and names as the old one. The tests find controls that way.
2. Supply `window.__inlay` when the URL has `?test`. The type is `TestHook` in
   `harness/app-adapter.ts`. It uses the names of the project glossary, with units. The old short
   names stay in `harness/old/`.
3. Save a file as a real browser download, with the same names and bytes. The new app has this from
   its first version, so the download tests are its requirements from the start.
4. Keep the storage format: database `collage`, its stores and keys, and the `localStorage` keys.
5. Show the canvas at the same CSS size. Snapping is measured in screen pixels.

Two places depend on the old page's structure and may need a change for the new app: the toast is the
last element with the role `status`, and a template's Use button shares a `div` with its More button.

## What it does not cover

- The new adapter has never run, because there is no new app.
- Real phones, the real share sheet, printing, HEIC photos, and iOS canvas size limits.
- Pinch outside Chromium. Only Chromium can send real touch points.
- How animations look. Most tests ask for reduced motion. `parity-clamp.spec.ts` turns motion on and
  compares where a photo ends, but not the frames of a transition, the fling of the ruler, or the
  loading shimmer.
- Screen readers, keyboard focus order, and hover states.
- Long press on the step buttons, double tap to reset, the toolbar swipe, and the offset rubber band.
- Story density and the known bugs, on purpose.
- Screens that the walk does not visit, such as each single adjustment tool and each margin side.
- `docs/behaviors-to-keep.md` is not mapped to tests row by row.
- Linux. The suite was run on macOS; the CI workflow has not run yet.
