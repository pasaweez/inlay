# Move Inlay to React

Status: accepted by the owner on 2026-12-24. Step 1 is next.

## Goal

Turn the one-file app (`index.html`, v5.9) into a monorepo with one app, `apps/web`: React, TypeScript, Tailwind, shadcn/ui. It must work the same as before. Then put it online at `inlay.helix-code-labs.com`, and write a README that shows it.

Not in this work: offline support, new features, and the bugs in "Later issues".

## What we measured

The old app ran in headless Chromium, WebKit, and Firefox on macOS. Test photos were synthetic. No real phone was used.

| Fact | What it means for the plan |
|---|---|
| Chromium and Firefox export the same pixels each time (6 of 6 runs). | Pixel tests are possible. |
| WebKit differs in the first context of a process: at most 6 levels, under 2 % of pixels. | WebKit needs a warm-up run or a small tolerance. |
| Browsers differ from each other in up to 39 % of pixels. | Never compare two browsers. |
| Snap distance is 6 screen pixels, so a drag depends on the shown size of the canvas. | Old and new must show the canvas at the same CSS size in drag tests. The same window size is not enough. |
| `geo()` changes the photo offset while it draws. | A pure rewrite can change behavior here with no error. It needs its own test. |
| All five problems in the README are real. | They are not parity targets. |
| **Save file** never works outside Claude. | It must change before launch. |
| An imported template can run a script through its background color. | It must be fixed before launch. |

## Decisions

The owner decided these three:

- **The look stays 100 % the same.** shadcn/ui gives the behavior of a part, such as a dialog or a menu. The style comes from the old CSS, not from the shadcn defaults. Where a shadcn part cannot match the old look or behavior, use a plain element and say why.
- **One way to save: a normal browser download.** The Claude save path goes away. The new app has the download from its first version, because without it there is no save to test. It is a known difference.
- **Showcase photos come from free sources.** Each has its source, author, and license in the repo.

The other decisions:

1. **Keep this repo.** Nothing needs a new one. The history and links stay.
2. **Copy parts of `react-nestjs-boilerplate`, not all of it.**
   - Take: pnpm workspace, TypeScript, Oxlint, Prettier, Vitest, Playwright and axe, Vite, Tailwind, shadcn/ui, the nginx image, pinned CI actions, secret scan, and the shape of `AGENTS.md`, `CONTEXT.md`, and the ADRs.
   - Leave out: `api`, `events`, `mcp`, `nest-common`, `schemas`, Prisma, Redis, Better Auth, Orval, Socket.IO, and the compose tests. There is no backend.
   - Leave out: TanStack Router and Query. There is one screen and no server data.
   - Leave out: Turborepo. One package has nothing to order or cache between packages. Add it with the second package.
   - Edit: the `Dockerfile` and CI of the template build the backend, so they need a web-only version.
3. **Rewrite beside the old app, then switch.** The old file stays byte-identical as a test fixture until the switch.
4. **Bugs are fixed after parity, in their own pull requests.** A refactor that also fixes bugs cannot be proven equal.
5. **Drawing and gestures stay outside React state.** Excalidraw and tldraw keep fast pointer data outside it. React docs name `useSyncExternalStore` for existing non-React code. An experiment settles the exact store (see below).
6. **Stored data keeps its format.** Old short names (`ox`, `s`, `fx`) exist only in the storage code, which maps them to glossary names. Template JSON files must open in both versions. Data does not move between web addresses by itself.

## Tests that prove parity

- One Playwright suite runs through two adapters, `old` and `new`. Old internal names exist only in the old adapter.
- Both apps run in the same job and the same browser. The test compares the decoded pixels of the two exports. No stored image from another machine is used.
- CDN files are served from local copies. Clock, random values, and motion are fixed.
- Scope: each working row of the feature list: photos, 15 layouts, 7 papers in both directions, frame, adjust, zoom, drag, pinch, wheel, swap, fit, undo, templates, all export paths, keyboard, reload, phone and desktop.
- Extra cases:
  - Change the Layout with motion on and a controlled clock. A moving Cell clamps the photo offset in another way than a still one, so tests with reduced motion miss it.
  - Draw a thumbnail with a photo at its offset limit, on papers where the thumbnail height is rounded: 4×6 landscape, 5×7, 6×8 portrait, 8×10 landscape, A4, and Story. Old and new need the same canvas pixels, so also the same device pixel ratio.
  - Pan to an edge, change margin, layout, and paper, then change back. Compare offsets, export, and undo.
  - Open a project and a template file that the old app saved. Include old formats that `migrate()` handles.
  - Wheel zoom. React adds wheel listeners as passive, so `preventDefault()` needs a manual listener.
- Known bugs are listed as known differences, never as expected results.
- Look of the UI: the owner wants it 100 % the same. Take full-page screenshots of `old` and `new` in the same run and browser, and compare them. Cover each tab, dialog, and menu, at phone and desktop size, in light and dark mode. The allowed difference is what the old app shows against itself. Also compare roles, names, and behavior.
- **Test the tests.** Break at least 10 behaviors in a copy of the old app, one at a time. Each break must fail a test.

## Names, functions, comments

- `docs/CONTEXT.md` is the glossary, in the format of the boilerplate: term, meaning, words to avoid. It is written before the new code, from the specs, the UI text, and the old code.
- First terms: Project, Sheet, Cell, Photo, Layout, Paper Size, Margin, Spacing, Corner Radius, Adjustment, Template, Offset, Zoom, Fit, Fill, Snap, Guide, Borderless Print, Edge Allowance, Export.
- The glossary also defines the coordinate spaces: percent of sheet width, canvas pixel, CSS pixel, photo pixel, millimetre, fraction of a cell, fraction of the layout area, and fraction of the sheet width. The old code mixes these.
- A number with a unit has the unit in its name: `marginPercent`, `snapDistanceCssPx`, `saveDelayMs`, `paperWidthMm`.
- A linter can ban wrong words. It cannot prove that the right word is used. Review checks that.
- Function size: there is no standard number, and good sources disagree. Rule: split when a part has its own name and can be read alone. Join when you must read both parts to understand one. A lint warning, not an error, starts at 60 lines or complexity 15. These two numbers are our choice.
- Comments say why: a browser limit, a printer limit, or a past bug. Every "why" comment in the old code moves over or gets a reason for its removal.

## Experiments before the design is fixed

| Question | Measure | Choose |
|---|---|---|
| Which store: `useReducer`, or a small store with `useSyncExternalStore`? | React commits and frame time during a 5 s drag and a 5 s zoom on the ruler. Chromium only, 5 runs, 4 photos, no color adjustments. Both options, with the old app as the reference | The simpler one, unless it is slower than the old app |
| Do old and new match on Linux CI? | Pixel difference in 6 runs for each browser | Exact match, or the smallest tolerance the old app needs against itself |
| Which clip format? | Size, sharpness, and real display on GitHub, in light, dark, and reduced motion | The smallest one that plays and can be paused |

## Order of work

| Step | Pattern | Done when |
|---|---|---|
| 1. Test suite on the old app | Builder and verifier | Green 6 times in a row, and all planned breaks are caught |
| 2. Glossary, types, and module interfaces | One agent, then one reviewer | Merged. No lane may change them alone |
| 3. Empty React app, stub files, CI, image, first deploy | One agent | The stubs compile, the image runs, and a rollback was tried |
| 4. Build: (a) drawing, geometry, export; (b) storage, photos, templates; (c) editor and test hook; (d) UI components, start file, styles | Lanes, one worktree each | The checks of each lane pass |
| 5. Join and prove parity | Reviewers: behavior, code and names, accessibility | The full suite is green on `new`, with only listed differences |
| 6. Launch fixes: no blank save, safe template import | One agent, one pull request each | Each has a test that failed first |
| 7. Launch | Builder and verifier | The checks in "Deploy" pass |
| 8. README and clip | Builder and verifier | A person who does not know Inlay can say what it does after one look |

**Stub files in step 3.** Each file that has a signature block in `docs/ARCHITECTURE.md` is added with this signature and a body that throws "not implemented". The files in `domain/` are written in full. So all four lanes compile from the first day, and lane (d) can build against the `Editor` interface before lane (c) is ready. After step 3 the signatures live in the code. The same pull request deletes the blocks in `docs/ARCHITECTURE.md`, and only the text about them stays.

**Deleted after the switch**, in the pull request that removes the old app: `docs/legacy-names.md` and the table "Old lines and new files" in `docs/ARCHITECTURE.md`. The tables about saved data move next to the storage code first.

Step 8 is last because the clip must show an export that works.

## Deploy

- CI builds a web image. The server runs this image, checks its health, and goes back to the old image by itself when the check fails.
- The app is a public static page with no login. Photos never leave the browser.
- Checks from outside: the address and its assets give 200, a missing asset gives 404, and the security headers are present.
- For all steps on the server, follow the private runbook.

## README

- 5 of 22 READMEs of similar tools use a clip. 0 of the 4 small collage projects do. Proof that a clip helps is weak. A still image is needed in any case.
- Shape: name and one line, live link, one hero visual, features, how to run, license.
- An MP4 file in the repo does not play in a README. A GIF plays and gets a pause button. An animated WebP was much smaller in one test (361 KB against 1,550 KB) but gets no pause button.
- The clip comes from a script, so it can be made again after a UI change.
- Photos: from free sources, CC0 first, with no recognizable people, logos, or art, and with a license note.

## Proof from outside

- The old app, for behavior.
- ImageMagick or ExifTool, for pixel size and DPI.
- A real iPhone and a real Android phone: add, pinch, export, share, and the largest paper size.
- One 4×6 print, measured with a ruler.

## Later issues

If loading fails at start, the empty project can replace the saved one. Two tabs overwrite each other. A failed photo save is silent. Edits just before a reload are lost. Transparent PNG turns black. Margin buttons stick on some papers. The Photos tab cannot select a cell. Filled cells cannot be reached by keyboard. Story DPI is wrong. Fewer cells drop photos with no notice. No offline support.
