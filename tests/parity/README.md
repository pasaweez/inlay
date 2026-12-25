# Parity tests

This suite checks that the React app in `apps/web` looks and works like the old app in `index.html`.

## What it proves

A **reference** and a **candidate** run side by side, in the same job and the same browser. The
reference is always the old app. `INLAY_CANDIDATE` says which app the candidate is: `old` or `new`.
Without it the candidate is the old app, except in CI, where it must be set. The report shows it in its
title, and each test name has the tag `@candidate-old` or `@candidate-new`. The suite stores no images.

| Tests | Run on | Check |
|---|---|---|
| `parity-export.spec.ts` | both | exported pixels, JPG bytes, project state, photo sizes; everything in storage after the same edits; a project and a template file move each way |
| `parity-screens.spec.ts` | both | at the tabs, tools, dialogs, and menus, on a desktop and a phone size, light and dark: screenshot, accessibility tree, control states, transitions, animations, and hover colors. Also the animations that scripts start |
| `parity-clamp.spec.ts` | both | the old app clamps a photo while it draws: in a layout change with motion on, and in the sheet strip |
| Other `*.spec.ts` | candidate | behavior |
| `known-bugs.spec.ts` | reference | what the old app does wrong today; **not** a requirement for the new app |

Exported pixels must be equal. A screenshot of the new app may differ by 2 of 255 levels, because Chromium
blends the edges of some letters differently. The old app gives no difference against itself.

Chromium runs everything. Firefox and WebKit run the tests marked `@cross-browser`.

## Run

From the repository root, with Node 24 and pnpm:

```sh
pnpm install
pnpm --filter @inlay/parity install-browsers   # into tests/parity/browsers/
pnpm test                                      # first run downloads the CDN files
pnpm --filter @inlay/parity test:repeat        # 6 runs in a row
pnpm --filter @inlay/parity test:mutations     # deliberate breaks of the old app, each must fail
```

Each checkout needs the browsers, about 1.2 GB. Several checkouts can share one folder: set
`PLAYWRIGHT_BROWSERS_PATH` to it for `install-browsers` and for the tests.

The breaks are in every `scripts/mutations*.ts`. Each file exports `mutations`.

CI runs the suite in the Playwright container, which has the browsers. Its tag must be the version of
`@playwright/test` here.

The CDN files are checked against `cdn-files.json`. Nothing else may be loaded from the network.
The report with reference, candidate, and difference images is in `playwright-report/`.

## How the new app plugs in

```sh
INLAY_CANDIDATE=new INLAY_NEW_URL=http://localhost:4173/ pnpm test
```

The new app must:

1. Give its controls the same roles, names, and states as the old one. The tests find controls that way
   and compare the accessibility trees.
2. Supply `window.__inlay` when the URL has `?test`. The type is `TestHook` in
   `harness/app-adapter.ts`. It uses the names of the project glossary, with units. The old short
   names stay in `harness/old/`.
3. Save a file as a real browser download, with the same names and bytes. The new app has this from
   its first version, so the download tests are its requirements from the start.
4. Keep the storage format: database `collage`, its stores, keys, record shapes, and value types, and
   the `localStorage` keys.
5. Show the canvas at the same CSS size. Snapping is measured in screen pixels.
6. Give the toast and the progress chip the role `status`, and the toast `aria-live="polite"`.

### Places that depend on the old page's structure

Each of these may need a change for the new app, if its build differs:

| Place | What the tests expect |
|---|---|
| Messages | every element with the role `status` that shows text is a message, and the toast is the last one |
| Templates | the Use button of a template shares a `div` with its More button |
| `addPhotosKey()` | `input[aria-label="Add photos"]` may exist next to the button with the same name; the key is the `button` |
| Center | the first and the last button named `Center` are different controls |
| Rename | the field of a template being renamed is the last textbox named `Template name` |
| Canvas | it has the label `Sheet canvas` |
| Sheet strip | each sheet button holds a `canvas` |
| Exported image | it has the alt text `Exported collage`, and gets a new `blob:` address each time it opens |
| Layers | an open menu has the role `menu` and a dialog the role `dialog`; a later one comes later in the page |

## Known differences

`harness/known-differences.ts` lists each accepted difference: the test, the screen or label, the reason,
and a link to the decision. It counts only with `INLAY_CANDIDATE=new`. A listed difference that is gone
fails the test. An entry without `comparison` expects the whole test to fail. The list is empty.

## What it does not cover

- Real phones, the real share sheet, printing, HEIC photos, and iOS canvas size limits.
- Pinch outside Chromium. Only Chromium can send real touch points.
- The frames of an animation. The tests compare how each one is defined, not how it looks on the way.
  The canvas animations, the fling of the ruler, and the loading shimmer are not compared.
- Color text edges (LCD text). Chromium runs with grey edges. On Linux it picked color edges for the
  title of the new app on a phone-size screen, and grey ones in the old app.
- The pixels of a sharp screen (2x). One test checks where the menu opens there. A run by hand on 2026-12-25
  found only edges of buttons that were up to 19 of 255 levels off.
- What a screen reader says, and keyboard focus order.
- Press and focus styles, and hover on a control that another element covers.
- The long-press menu of a phone.
- A double tap on an Adjust ruler. It does nothing in the old app, against row 85 of the behavior list. The new app resets the level.
- Story density and the known bugs, on purpose.
- Screens that the walk does not visit, such as each single adjustment tool and each margin side.
- `docs/behaviors-to-keep.md` is not mapped to tests row by row.
