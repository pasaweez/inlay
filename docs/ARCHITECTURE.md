# Architecture

The modules of `apps/web/src`, their public functions, and who owns what. The words come from [CONTEXT.md](CONTEXT.md). The plan is in [specs/react-migration/spec.md](../specs/react-migration/spec.md). Old names are in [legacy-names.md](legacy-names.md). Line numbers point to `index.html` (v5.9).

Status: step 3 of the plan. The signatures are in the code, `domain/` is written in full, and the rest are stubs that throw "not implemented". The store is chosen, see [The store experiment](#the-store-experiment).

**The signatures live in the code.** This document keeps only the text about them, so that the two cannot disagree.

## The main ideas

1. **Drawing reads. It never writes.** The old `geo()` changed the Project while it drew. Now a drawing function returns the Sheet that it drew, and the caller gives that Sheet to the store.
2. **Every input is a parameter.** The old drawing code read global state, `localStorage`, and form fields. Now the caller passes the Sheet Style, the Adjustments, and the Edge Allowance.
3. **Old field names stop at `storage/legacyFormat.ts`.** Saved data keeps its format.
4. **Fast pointer data is not React state.** Drag, Pinch, Stretch, Guides, and Cell Animations live outside React.

## Folders and lanes

```text
apps/web/src/
  domain/      contract   types, fixed lists, small document helpers
  geometry/    lane a     where things are, with no canvas and no browser
  drawing/     lane a     canvas pictures, Preview loop, Cell Animations
  export/      lane a     files: size, JPEG, ZIP, save, share, test sheets
  storage/     lane b     IndexedDB, localStorage, old data formats
  photos/      lane b     Photo Library, decoding, placing, Samples
  templates/   lane b     Template list, make, apply, import, export
  editor/      lane c     store, actions, gestures, keyboard, start, exported files
  testing/     lane c     the small hook for the parity tests
  ui/          lane d     React components
  main.tsx     lane d     makes the Editor, starts React
  styles.css   lane d     Tailwind, theme tokens, the plain CSS that stays
```

A lane changes only its own folders. The files in `domain/` and the signatures in the files linked below are the contract. No lane changes them alone. A file that is not linked below is private to its lane.

Lane d builds against the `Editor` interface. It needs no finished code of lane c: a small fake `Editor` with a real store state is enough for the look, the menus, and the dialogs.

| Folder | May import |
|---|---|
| `domain` | nothing |
| `geometry` | `domain` |
| `drawing` | `domain`, `geometry` |
| `export` | `domain`, `geometry`, `drawing` |
| `storage`, `photos` | `domain` |
| `templates` | `domain`, `storage` |
| `editor` | all of the above. Not `ui`: it calls back through the options of `createEditor()` and `attachStage()` |
| `ui` | `domain`, `geometry`, `drawing`, `export`, `editor`. Not `storage`, `photos`, `templates`: the `Editor` object gives them |
| `testing` | all, but not `ui` |
| `main.tsx` | `ui`, `editor`, `testing`, `styles.css` |

React is allowed in `ui`, in `main.tsx`, and in the one hook file `editor/useEditor.ts`. No other folder imports React. `pnpm lint` checks this table with [check-imports.ts](../apps/web/scripts/check-imports.ts).

### Files of each lane

| Lane | Files |
|---|---|
| Contract | `domain/types.ts`, `domain/catalog.ts`, `domain/paper.ts`, `domain/project.ts`, `domain/numbers.ts` |
| (a) | `geometry/sheetGeometry.ts`, `geometry/photoGeometry.ts`, `geometry/snapping.ts`, `drawing/drawSheet.ts`, `drawing/adjustPixels.ts`, `drawing/cellAnimations.ts`, `drawing/sheetPreview.ts`, `drawing/motion.ts`, `export/exportSheet.ts`, `export/testSheets.ts`, `export/saveFile.ts` |
| (b) | `storage/legacyFormat.ts`, `storage/projectStorage.ts`, `storage/autosave.ts`, `storage/settings.ts`, `photos/photoLibrary.ts`, `photos/photoFiles.ts`, `photos/placePhotos.ts`, `photos/samplePhotos.ts`, `templates/templateLibrary.ts`, `templates/applyTemplate.ts` |
| (c) | `editor/editorStore.ts`, `editor/useEditor.ts`, `editor/projectChanges.ts`, `editor/editorActions.ts`, `editor/canvasGestures.ts`, `editor/keyboardShortcuts.ts`, `editor/exportedFiles.ts`, `editor/createEditor.ts`, `testing/testHook.ts` |
| (d) | all of `ui/`, `main.tsx`, `styles.css` |

## Who owns which state

| State | Owner | Saved | In Undo |
|---|---|---|---|
| Project (Sheets, current Sheet, Sheet Style, Adjustments) | `editorStore` | IndexedDB, by `autosave` | Yes |
| History Steps | `editorStore` | No | It is the history |
| Selected Cell, active Tab and tool, Swap Mode, Hold for Original | `editorStore` | No | No |
| Toolbar collapsed | `editorStore` | `localStorage`. `createEditor` watches the value and calls `saveIsToolbarCollapsed()` when it changes | No |
| Progress of Add Photos | `editorStore` | No | No |
| Drag, Pinch, wheel, Stretch, Guides | `canvasGestures` | No | No |
| Cell Animations | `cellAnimations`, one object made in `createEditor` | No | No |
| Crossfade, preview canvas, draw loop | `sheetPreview` | No | No |
| Photos, thumbnails, Preview Bitmaps | `photoLibrary` | IndexedDB. `editorActions` calls `savePhoto()` after `loadPhotoFile()` and `createSamplePhotos()` | No |
| Exported files | `editor/exportedFiles.ts`, inside `getExportedFile()` | No | No |
| Files prepared for the system share dialog | `ui/ExportDialog` | No | No |
| Edge Allowance | `settings` | `localStorage` | No |
| Templates | `templateLibrary` | `localStorage` | No. Some Toasts have their own Undo |
| Export choices (range, format, size) | `ui/ExportDialog` | No | No |
| Open menu, dialog, Toast, Number Pad, Ruler motion | the component in `ui` | No | No |

**`isEditingPhoto` does not promise a Photo.** `selectedCellIndex` can be null, or the Photo can still load, while the mode is on:

- The user deletes a Sheet from the Sheet Strip menu during Photo Editing. The old code clears the selection but not the mode (line 621). The top bar keeps "Photo" and "Done". This is an old behavior. We keep it.
- The user replaces a Photo. Until the new one is loaded, `sizePhotoPx` is null.

So the gestures, `F`, Align, the Zoom Ruler, and the Fit tool check the Selected Cell and its Photo first: `status === 'ready'`. The old `cellMode()` (line 691) did this.

## The offset clamp

The old `geo()` (lines 503-506) wrote a smaller Offset into the Cell when the Offset was past its limit. It ran in each draw, also for the Sheet Strip, the Sheet Overview, the export list, and the exported file. So drawing changed the Project.

**Where it lives now.** The math is pure: `clampSheetOffsets()` in `geometry/photoGeometry.ts`. The write is in one place: `store.applyClampedSheet()`. It gets the Sheet that was drawn and the clamped one. It does nothing when the store holds a newer Sheet, because an export takes time and the user can edit meanwhile.

| Who draws | Who writes the result |
|---|---|
| `sheetPreview`, once per animation frame | its `onSheetClamped` callback, set in `createEditor` |
| Sheet Strip, Sheet Overview, export list | the component calls `applyClampedSheet()` with the returned Sheet |
| `exportSheet()` | `Editor.getExportedFile()` |
| Nobody: Drag, Pinch, wheel, Align, `setZoom()` | the gesture or action. It uses `measurePhotoInCell()` with the size of the preview canvas |

The Fit tool only measures. The old code also clamped there (line 865), but with the same canvas size as the Preview, so the Preview does the same clamp in its next draw.

Rules for parity. The tests must cover each one:

1. **Clamp with the same rects that are drawn.** While a Cell moves to a new place, the old code clamped to the moving rect, and that rect had no Cover Rect. This changes the result for good. We ran the old functions in Node, with each start Offset first clamped to its old Cell. 4×6 paper, 15 layouts, each pair, 3 photo shapes, 4 zooms, 3 start offsets, 16 frames, 24,192 cases per row.

   | Paper and Fit Mode | Cases where the moving Cell ends with another Offset | Largest difference |
   |---|---|---|
   | 4×6, Fill | 0 | 0 |
   | 4×6, Fit | 5,466 (none at Zoom 1) | 0.28 of a Cell |
   | 4×6 borderless, Fill | 12,158 | 0.66 of a Cell |
   | 4×6 borderless, Fit | 4,644 (none at Zoom 1) | 0.28 of a Cell |

   With reduced motion there is no moving rect, so tests with reduced motion do not see this. At least one parity test must run with motion and a controlled clock.
2. **Clamp with the size of the canvas that is drawn.** The canvas height is a whole number, so a small canvas has a slightly different ratio. When the exact height of a thumbnail is not a whole number, drawing it can lower an Offset that is at its limit. The Sheet Strip draws 68 canvas pixels wide. There this happens on 4×6 landscape, 5×7, 6×8 portrait, 8×10 landscape, A4, and Story. It does not happen on 4×6 portrait, 6×6, 6×8 landscape, and 8×10 portrait. The export list (64 wide) and the Sheet Overview (160 wide) have other lists. We calculated this in Node for preview canvases 300 to 1000 wide.
3. **The order of change, resize, clamp, and Commit is part of the behavior.** A resize draws and clamps at once (line 573). So the order decides if the History Step holds the Offset before or after the clamp. Do not resize from a store listener or a React effect: it would run before the Commit of a Template.

   | Action | Order | The History Step holds the Offset |
   |---|---|---|
   | `setPaper()` | change, resize, commit | after the clamp |
   | `applyTemplate()` | crossfade, change, commit, resize | before the clamp |
   | `setLayout()` | change, commit. The next frame clamps | before the clamp |
   | `undo()`, `redo()` | crossfade, bring the step back, resize | no new step |
   | Start, after loading | change, commit, resize | before the clamp |
   | `startNewProject()` | open, resize | no Photos |

   Each of these actions resizes before the next draw, or the Preview clamps with the new paper on the old canvas. Then an Offset is lost for good. Ruler and gesture changes are drawn while they run, so earlier frames have clamped most of them before the Commit.
4. **Only drawn Sheets are clamped.** During a Margin change that is the Current Sheet. The others follow about 60 ms after the Commit, when the Sheet Strip draws, and only with two Sheets or more. See [When the Sheet Strip draws](#when-the-sheet-strip-draws).
5. **A clamp makes no History Step and starts no Autosave.** The store tells its listeners only when an Offset really changed.

Rules 1 and 2 look like bugs. We keep them until parity is proven. Then one pull request can clamp once, in the store, and drop the callback.

## Contract: domain

Signatures: [`domain/types.ts`](../apps/web/src/domain/types.ts).

Signatures: [`domain/catalog.ts`](../apps/web/src/domain/catalog.ts).

Signatures: [`domain/paper.ts`](../apps/web/src/domain/paper.ts).

Signatures: [`domain/project.ts`](../apps/web/src/domain/project.ts).

`domain/numbers.ts` has `clampNumber(value, min, max)`. Nothing else goes there without a second user.

## Lane a: geometry, drawing, export

### geometry

Pure functions. No canvas, no browser, no React. Unit tests with Vitest.

Signatures: [`geometry/sheetGeometry.ts`](../apps/web/src/geometry/sheetGeometry.ts).

Signatures: [`geometry/photoGeometry.ts`](../apps/web/src/geometry/photoGeometry.ts).

Signatures: [`geometry/snapping.ts`](../apps/web/src/geometry/snapping.ts).

### drawing

Signatures: [`drawing/drawSheet.ts`](../apps/web/src/drawing/drawSheet.ts).

Signatures: [`drawing/adjustPixels.ts`](../apps/web/src/drawing/adjustPixels.ts).

Signatures: [`drawing/cellAnimations.ts`](../apps/web/src/drawing/cellAnimations.ts).

The Preview reads the running animations through functions that only `drawing/` uses. A move and a fade of one Cell share one place, so the new one replaces the old one. A change of a Photo Transform has its own place.

Signatures: [`drawing/sheetPreview.ts`](../apps/web/src/drawing/sheetPreview.ts).

Signatures: [`drawing/motion.ts`](../apps/web/src/drawing/motion.ts).

### export

Signatures: [`export/exportSheet.ts`](../apps/web/src/export/exportSheet.ts).

Signatures: [`export/saveFile.ts`](../apps/web/src/export/saveFile.ts).

Signatures: [`export/testSheets.ts`](../apps/web/src/export/testSheets.ts).

## Lane b: storage, photos, templates

### storage

Signatures: [`storage/legacyFormat.ts`](../apps/web/src/storage/legacyFormat.ts).

Signatures: [`storage/projectStorage.ts`](../apps/web/src/storage/projectStorage.ts).

Signatures: [`storage/autosave.ts`](../apps/web/src/storage/autosave.ts).

Signatures: [`storage/settings.ts`](../apps/web/src/storage/settings.ts).

The save functions return `false` when the browser refuses. The caller shows the Toast.

### photos

Signatures: [`photos/photoLibrary.ts`](../apps/web/src/photos/photoLibrary.ts).

`createEditor` connects both callbacks. Each one asks for a draw of the Preview. `onPhotosChanged` also raises `photoLibraryRevision` in the store, so the Sheet Strip and the Photos tab know about it. After a reload the thumbnails are ready later than the Project, and nothing else tells the UI.

`photos/photoFiles.ts` and `photos/samplePhotos.ts` are used only by the Photo Library. They have no public contract.

Signatures: [`photos/placePhotos.ts`](../apps/web/src/photos/placePhotos.ts).

### templates

Signatures: [`templates/templateLibrary.ts`](../apps/web/src/templates/templateLibrary.ts).

Signatures: [`templates/applyTemplate.ts`](../apps/web/src/templates/applyTemplate.ts).

## Lane c: store, actions, gestures

### editor

**Tab and Photo Editing.** The old app had one value for both. Selecting a Cell from any Tab starts Photo Editing with the Zoom tool. Leaving it with Done, Escape, Undo, or a change of Sheet always shows the Layout tab, not the Tab from before. So `selectCell()` sets `activeTab` to `'layout'` when Photo Editing starts.

The other modules see only this interface.

Signatures: [`editor/editorStore.ts`](../apps/web/src/editor/editorStore.ts).

Signatures: [`editor/useEditor.ts`](../apps/web/src/editor/useEditor.ts).

`editor/projectChanges.ts` holds pure functions from Project to Project: change Layout, swap Cells, set Fit Mode for one or all, rotate, flip, add, duplicate, move, delete, and clear a Sheet, set Paper Size. They have no public contract outside `editor/`.

Signatures: [`editor/editorActions.ts`](../apps/web/src/editor/editorActions.ts).

Signatures: [`editor/canvasGestures.ts`](../apps/web/src/editor/canvasGestures.ts).

Signatures: [`editor/keyboardShortcuts.ts`](../apps/web/src/editor/keyboardShortcuts.ts).

**Escape has one owner: this file.** It calls `closeTopLayer()`. When that returns false, it clears the selection. `closeTopLayer()` closes one thing: the menu, or the Image Viewer, or the top Dialog. The Radix parts listen for Escape too, so each of them gets `onEscapeKeyDown={(event) => event.preventDefault()}`. Then one key press closes one thing.

`editor/createEditor.ts` makes the objects of all lanes, connects them, and loads the saved Project. It is the only place that knows all modules.

Signatures: [`editor/createEditor.ts`](../apps/web/src/editor/createEditor.ts).

**Start.** `createEditor` loads the Photos, then the Project. It changes the Project, commits, and resizes, in this order. With no saved Project it only commits. Both start the Autosave, as before. So a user who changed something before the load ended can still undo to it.

**Exported files.** `getExportedFile()` does all of the old `blobFor()`: look for a file with the same content, open the full-size source, call `exportSheet()`, write the clamp, close the source, and keep the file under the clamped Sheet. It keeps one file for each Sheet. A file is old when the Sheet, the Sheet Style, the Adjustments, the size, or the format changes, and with Borderless Print also when the Edge Allowance changes.

**The system share dialog** opens only directly after a tap. So `ExportDialog` calls `getExportedFile()` for all Sheets first and keeps the files. It does this again when `commitCount`, the settings, or the Edge Allowance change, and the button is off meanwhile. The tap only calls `shareFiles()`. There is no `await` before it.

### testing

Signatures: [`testing/testHook.ts`](../apps/web/src/testing/testHook.ts).

It gives the parity tests the state and the Cell rects, in glossary names. The `new` test adapter reads it. Its type is `TestHook` in [tests/parity/harness/app-adapter.ts](../tests/parity/harness/app-adapter.ts).

| `TestHook` method | From |
|---|---|
| `isReady` | `store.getState().commitCount > 0` |
| `isBusy` | the Photos that still load |
| `hasUnsavedChanges` | the Project in the store against the Project in storage |
| `readProject`, `readSelectedCellIndex` | `store.getState()` |
| `readPhotos` | `photoLibrary` |
| `readSnapGuideCount` | `getSnapGuideCount()` |
| `readCellRectsCssPx` | `getCellRects()`, `getCanvasSize()`, and the canvas element |

The tests read the Toast and the progress chip from the page, not from the hook. So both have `role="status"`, no other shown element has that role, and the Toast is the last one.

## Lane d: UI

One file for each part of the screen:

| Part | Files in `ui/` |
|---|---|
| Frame of the app | `App.tsx`, `TopBar.tsx`, `TabBar.tsx`, `CollapsibleToolbar.tsx` |
| Stage | `SheetStage.tsx`, `EmptyCellPickers.tsx`, `HoldForOriginalButton.tsx`, `SheetStrip.tsx` |
| Tools | `ToolKeys.tsx`, `ToolPanel.tsx`, `PaperSizeBar.tsx`, `LayoutIcon.tsx`, `Ruler.tsx`, `NumberPad.tsx`, `toolDefinitions.ts` |
| Dialogs | `Dialog.tsx`, `ExportDialog.tsx`, `EdgeAllowanceDialog.tsx`, `SheetOverviewDialog.tsx`, `TemplatesDialog.tsx`, `ImageViewer.tsx` |
| Small parts | `Menu.tsx`, `menuItems.ts`, `Toast.tsx`, `ProgressChip.tsx`, `SelectionHighlight.tsx`, `formatValues.ts`, `photoPicker.ts`, `openLayers.ts` |
| shadcn/ui parts | `shadcn/dialog.tsx`, `shadcn/dropdown-menu.tsx`, `shadcn/button.tsx`, `shadcn/input.tsx`. They have their own folder: on macOS `dialog.tsx` and `Dialog.tsx` are the same file name |

`openLayers.ts` knows which menu, Image Viewer, and Dialogs are open. `main.tsx` gives its `closeTopLayer()` and `hasOpenDialog()` to `createEditor`.

### When the Sheet Strip draws

It waits 60 ms, then reads the newest Project from the store and draws. Only three values start the wait: `commitCount`, `currentSheetIndex`, and `photoLibraryRevision`. A new change starts the wait again.

It must not listen to `project`. During a Margin change it would draw before the Commit, clamp the other Sheets, and lose their Offsets. See rule 4 of the clamp.

The Ruler and the Number Pad take plain props. They know nothing about Margin or Zoom:

Its props, `RulerProps`: [`ui/Ruler.tsx`](../apps/web/src/ui/Ruler.tsx).

The UI gets the `Editor` object from `useEditor()` and the state from `useEditorState()`.

### shadcn/ui parts and plain elements

shadcn/ui is [not a component library](https://ui.shadcn.com/docs): it copies the code of a part into our repo, and we change it there. We take the behavior and replace every class of its default style with the old look. When a part would change the look, the role, or the keys, we use a plain element.

Choose **Radix UI** when adding a part. The [docs](https://ui.shadcn.com/docs/components/dialog) now offer Base UI, React Aria, and Radix UI, and their props differ. The boilerplate already uses Radix UI.

| File in `ui/` | Part | Why |
|---|---|---|
| `Dialog.tsx`, used by `ExportDialog`, `EdgeAllowanceDialog`, `SheetOverviewDialog`, `TemplatesDialog` | shadcn `dialog` | Focus stays inside, and the rest of the window cannot be used. The old Dialog had neither |
| `ImageViewer.tsx` | shadcn `dialog` | It opens above the Export Dialog. A plain element there cannot get taps or focus, because the open Dialog blocks everything outside it |
| `Menu.tsx` | shadcn `dropdown-menu` | Arrow keys, focus, and a place that stays inside the window |
| Buttons with text and round icon buttons in `TopBar`, `Dialog`, `SheetStage`, and the dialogs | shadcn `button` | One list of looks (`cva` variants) for the old classes `ib`, `cta`, `bt`, and `x` |
| Template name in `TemplatesDialog` | shadcn `input` | Text field with one look |
| Export Size in `ExportDialog` | plain `<select>` | The shadcn [native select](https://ui.shadcn.com/docs/components/native-select) hides the arrow of the browser and draws its own. That changes the look |
| Borderless Print row in `ExportDialog` | plain `<button role="switch">` | The whole row is the switch. The shadcn `switch` is only the small round part |
| Sheets, Format, and Fit Mode choices | plain `<button aria-pressed>` | The shadcn `toggle-group` with one choice gives the roles `radiogroup` and `radio`. The old role is a button |
| `TabBar.tsx` | plain `<button role="tab">` | shadcn `tabs` changes the Tab on press and on focus. The old one does it on click, and a tap on the active Tab ends Photo Editing |
| `ToolKeys`, `ToolPanel`, `PaperSizeBar`, `SheetStrip` | plain `<button>` | Each has its own shape and pressed look. A shared part adds nothing |
| `Ruler.tsx` | plain element with `role="slider"` and a canvas | The shadcn `slider` moves a thumb. Here the marks move under a fixed needle, with a hold and a slowing motion |
| `NumberPad.tsx` | plain | No shadcn part does this. It also blocks the next tap on purpose |
| `Toast.tsx` | plain | One Toast with one action. The shadcn choice, `sonner`, is one more library with its own look and motion |
| `App`, `CollapsibleToolbar`, `EmptyCellPickers`, `HoldForOriginalButton`, `LayoutIcon`, `ProgressChip`, `SelectionHighlight` | plain | Nothing in shadcn/ui matches |

Rules for the four parts:

- **Never add the shadcn part called `Sheet`.** It is a panel at the edge of the window and [extends the Dialog](https://ui.shadcn.com/docs/components/sheet). Here a Sheet is what becomes one exported image. If we ever need it, its name is `SidePanel`.
- **Escape:** see `keyboardShortcuts`. The app closes the part through its `open` value.
- **Menu:** it opens on click, not on press. So stop the `onPointerDown` of the trigger and set `open` from the click. "New project" shows a second menu in the same place: change the items and keep the menu open.
- **The Toast has `aria-live="polite"`.** An open Dialog puts `aria-hidden` on all outside it, except elements with `aria-live`. Without it, a screen reader misses a Toast that shows while a Dialog is open.
- **Toast above a Dialog:** an open Dialog turns off taps outside it. The Toast needs `pointer-events: auto`, and `onPointerDownOutside` of the Dialog must ignore a tap on the Toast. Or "Undo" after deleting a Template cannot work.
- **Focus when a Dialog opens:** move it to the Dialog itself, with no outline. The Radix default is the first control, and that can show a focus ring that the old app did not show.
- Focus inside a Dialog and arrow keys in a menu are new. They go on the list of known differences.
- Remove all `dark:` classes and the animation classes from the copied files. The tokens and the old keyframes do this work.

### Theme tokens

The old CSS variables become Tailwind 4 theme tokens. A plain variable on `:root` holds both colors with `light-dark()`. `@theme inline` makes the utility classes from it, as the docs of [Tailwind](https://tailwindcss.com/docs/theme#referencing-other-variables) and [shadcn/ui](https://ui.shadcn.com/docs/theming#adding-new-tokens) show.

The tokens are in [`styles.css`](../apps/web/src/styles.css).

| Old variable | Light, dark | New variable | Class |
|---|---|---|---|
| `--bg` | `#ece6db`, `#161513` | `--surface` | `bg-surface` |
| `--s1` | `#f8f4ed`, `#22201d` | `--surface-raised` | `bg-surface-raised` |
| `--s2` | `#e3dbcc`, `#2e2b27` | `--surface-pressed` | `bg-surface-pressed` |
| `--ink` | `#1d1a16`, `#efe9df` | `--ink` | `text-ink` |
| `--mute` | `#6b6358`, `#a0978a` | `--ink-muted` | `text-ink-muted` |
| `--line` | `#d3c9b8`, `#3a3631` | `--line` | `border-line` |
| `--pri` | `#1d1a16`, `#efe9df` | `--solid` | `bg-solid` |
| `--priInk` | `#f8f4ed`, `#161513` | `--solid-ink` | `text-solid-ink` |
| `--acc` | `#c93a24`, `#ff7a5c` | `--brand` | `text-brand` |
| `--warn` | `#b4232a`, `#ff8a8a` | `--warning` | `text-warning` |
| no name, used twice | `#e6dfd2`, `#191816` | `--stage` | `bg-stage` |
| `--mono` | - | `--font-mono`, in `@theme` | `font-mono` |
| `--e` | - | `--ease-app`, in `@theme` | `ease-app` |
| `--ar` | - | `--sheet-aspect-ratio`, set by `SheetStage` | plain CSS |

- **`--bg` is not named `background`.** In this project Background is the color of the Sheet. The name `accent` is not used either: in shadcn/ui it is the hover color.
- **Dark mode needs no `dark:` class.** The classes read the variable, and the variable has both colors. Tailwind and shadcn/ui show another way, a selector with a second list of colors. `light-dark()` keeps the old way: one line for each token. The old app needs it already. [Browsers have it since May 2024](https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/light-dark).
- We compiled a small example with Tailwind 4.3.5. `light-dark()` comes out unchanged, also in the minified file.
- The old rules for `data-theme` are not ported. Nothing in the old app sets it.
- **Text sizes are written as `text-[13px]`, not as a token such as `text-body`.** The function `cn()` of the shadcn parts removes one of two classes that it thinks are the same kind. We ran it: `text-body text-ink` becomes `text-ink`, and the size is gone. `text-[13px] text-ink` stays.
- **`hover:` differs.** Tailwind 4 uses it [only on devices that can hover](https://tailwindcss.com/docs/upgrade-guide#hover-styles-on-mobile). The old rules (lines 163 and 277) have no such limit. Set `@custom-variant hover (&:hover);`, as the same docs show.
- Icons come from `lucide-react` 0.460.0, the version of the old script. Newer versions can have other shapes.

### CSS that stays plain CSS

These go in `styles.css`, always inside `@layer base` or `@layer components`. [A normal rule outside a layer beats every normal rule in a layer](https://developer.mozilla.org/en-US/docs/Web/CSS/@layer), so an old `button { padding: 0 }` with no layer would switch off all padding classes.

| Old CSS | Lines | Why utilities do not fit |
|---|---|---|
| Reset for `*`, `body`, `button`, and `:focus-visible` | 18-25 | Rules for elements, not for one component. They come after Preflight, the reset of Tailwind. Preflight stays, because the shadcn parts are made for it |
| The rule for reduced motion | 25 | One rule for all elements, with `!important` |
| All `@keyframes`, and the open and close motion that uses them | 43, 85, 92, 193, 273-288 | Keyframes are plain CSS in any case |
| Grid lines of the Stage | 54, 234 | Two gradients with two colors each |
| Edge fade of the Layout list and the Ruler | 138, 156 | Long masks. The one of the Layout list is off on a wide window |
| Selection Highlight | 123-131, 231-244 | One element with other looks for each group and window width |
| Rules that depend on the number of Tool Keys | 119-120 | `:has(:nth-of-type(6))` |
| Marks made with `::before` and `::after`: used Photo, Align key, switch, step numbers | 178-181, 305-310 | Shapes with counters and `calc()` |
| Window grid of `body` with its two forms | 194-206, 211-253 | One layout over many components. It reads best in one place |

All other old rules become classes in the component. The styles of view mode (`.focus`, `.vb`, `.focusHint`) are not ported.

## Old lines and new files

Each line of the script has one main home. When a line also has a part for another file, the note says so.

| Old lines | New file | Lane | Note |
|---|---|---|---|
| 408 | not ported | - | DOM helpers. React does this |
| 409 | `drawing/motion.ts` | a | |
| 410-418 | `domain/catalog.ts` | contract | 416: names and icons go to `ui/toolDefinitions.ts` |
| 419 | `ui/formatValues.ts` | d | |
| 420-422 | `domain/paper.ts` | contract | |
| 423-425 | `ui/toolDefinitions.ts` | d | |
| 426-428 | `domain/catalog.ts` | contract | |
| 429-430 | `ui/toolDefinitions.ts` | d | |
| 431 | `domain/catalog.ts` | contract | storage key: `storage/settings.ts` |
| 432-433 | `domain/project.ts` | contract | `clone` is not needed with data that never changes in place |
| 434 | `domain/numbers.ts` | contract | |
| 435-436 | `domain/paper.ts` | contract | text: `ui/formatValues.ts`. `SAFE` is not ported |
| 437 | `ui/formatValues.ts` | d | |
| 438 | `drawing/motion.ts` | a | |
| 439-443 | `domain/project.ts` | contract | |
| 444 | `domain/catalog.ts` | contract | |
| 445 | `storage/legacyFormat.ts` | b | |
| 446-448 | `ui/Toast.tsx` | d | |
| 449 | not ported | - | Haptics were removed. The function does nothing |
| 450-458 | `ui/SelectionHighlight.tsx` | d | |
| 459 | not ported | - | Icons become React components |
| 461-464 | `editor/editorStore.ts` | c | `fmt`, `range`: `ui/ExportDialog.tsx`. `guides`: `canvasGestures`. `guide`, `dl`: not ported |
| 465 | not ported | - | Read, but has no effect |
| 466-467 | `photos/photoLibrary.ts` | b | |
| 468 | `drawing/cellAnimations.ts` | a | |
| 469 | `ui/SheetStage.tsx` | d | |
| 471-477 | `storage/projectStorage.ts` | b | |
| 478-479 | `storage/autosave.ts` | b | |
| 481-486 | `geometry/sheetGeometry.ts` | a | |
| 487-490 | `storage/settings.ts` | b | standard values: `domain/catalog.ts`. The comment at 487-488 goes to `sheetGeometry` |
| 491-498 | `geometry/sheetGeometry.ts` | a | The memo is not needed: the Edge Allowance is a parameter |
| 499 | `drawing/drawSheet.ts` | a | |
| 500-506 | `geometry/photoGeometry.ts` | a | |
| 507-513 | `drawing/sheetPreview.ts` | a | |
| 514-520 | `drawing/drawSheet.ts` | a | |
| 521 | `editor/canvasGestures.ts` | c | |
| 522 | `drawing/cellAnimations.ts` | a | |
| 523 | `domain/project.ts` | contract | |
| 524-526 | `drawing/sheetPreview.ts` | a | |
| 527-533 | `drawing/adjustPixels.ts` | a | |
| 534 | `drawing/sheetPreview.ts` | a | |
| 535-543 | `drawing/drawSheet.ts` | a | animation part of 541-542: `sheetPreview` |
| 544-548 | `drawing/sheetPreview.ts` | a | empty and loading Cells |
| 549-551 | `drawing/drawSheet.ts` | a | |
| 552-557 | `drawing/sheetPreview.ts` | a | outline and Guides |
| 559-562 | `photos/photoFiles.ts` | b | |
| 563-569 | `photos/photoLibrary.ts` | b | |
| 570 | `drawing/sheetPreview.ts` | a | empty state: `ui/SheetStage.tsx` |
| 571-574 | `ui/SheetStage.tsx` | d | |
| 576-584 | `ui/SheetStrip.tsx` | d | `thumbSrc`: `photoLibrary` |
| 585-587 | `ui/SheetOverviewDialog.tsx` | d | |
| 588-591 | not ported | - | View mode. No button opens it |
| 592-603 | `ui/CollapsibleToolbar.tsx` | d | saved value: `storage/settings.ts` |
| 604-606 | not ported | - | View mode |
| 607-615 | `editor/editorActions.ts` | c | slide animation: `ui/SheetStage.tsx` |
| 616 | `domain/project.ts` | contract | |
| 617-621 | `ui/menuItems.ts` | d | what each item does: `editorActions` |
| 623-628 | `editor/editorStore.ts` | c | |
| 630-632 | `ui/ProgressChip.tsx` | d | |
| 633 | `storage/projectStorage.ts` | b | |
| 634 | `photos/photoLibrary.ts` | b | |
| 635-641 | `photos/photoFiles.ts` | b | |
| 642-649 | `photos/placePhotos.ts` | b | fades and Toasts: `editorActions` |
| 650-658 | `editor/editorActions.ts` | c | |
| 659-669 | `ui/photoPicker.ts` | d | |
| 670-676 | `ui/EmptyCellPickers.tsx` | d | |
| 677-679 | `ui/SheetStage.tsx` | d | |
| 680-686 | `photos/samplePhotos.ts` | b | 685 (saving) and 686: `editorActions` |
| 688-690 | `geometry/sheetGeometry.ts` | a | `toPt`: `canvasGestures` |
| 691 | `editor/editorStore.ts` | c | |
| 692-703 | `editor/editorActions.ts` | c | 699: `canvasGestures` |
| 704-707 | `geometry/snapping.ts` | a | |
| 708-732 | `editor/canvasGestures.ts` | c | stretch formulas in 719 and 724: `geometry/snapping.ts` |
| 734-755 | `ui/Ruler.tsx` | d | |
| 756-779 | `ui/NumberPad.tsx` | d | |
| 780-814 | `ui/Ruler.tsx` | d | |
| 816-817 | `ui/LayoutIcon.tsx` | d | |
| 818-828 | `ui/toolDefinitions.ts` | d | |
| 829-839 | `ui/ToolKeys.tsx` | d | |
| 840-842 | `ui/PaperSizeBar.tsx` | d | |
| 843 | `ui/SelectionHighlight.tsx` | d | |
| 844 | `ui/toolDefinitions.ts` | d | |
| 845-872 | `ui/ToolPanel.tsx` | d | |
| 873-876 | `ui/HoldForOriginalButton.tsx` | d | 876: `setIsShowingOriginal()` in `editorActions` |
| 877-878 | not ported | - | Unused set, and HTML escaping. React escapes text |
| 879-886 | `ui/ToolKeys.tsx` | d | |
| 887-889 | `editor/editorActions.ts` | c | size animation: `resizeSheetToStage()` in `ui/SheetStage.tsx` |
| 890-897 | `ui/ToolPanel.tsx` | d | place, Align, reset: `editorActions` |
| 898-902 | `editor/editorActions.ts` | c | |
| 904-905 | `ui/TabBar.tsx` | d | |
| 906 | not ported | - | Clears an element that is always empty |
| 907-917 | `ui/TopBar.tsx` | d | |
| 918-924 | `ui/TabBar.tsx` | d | |
| 925-927 | `ui/menuItems.ts` | d | |
| 928-936 | `ui/Menu.tsx` | d | |
| 937-938 | `editor/editorActions.ts` | c | |
| 940-943 | `ui/Dialog.tsx` | d | |
| 944-948 | `editor/keyboardShortcuts.ts` | c | |
| 950-957 | `templates/templateLibrary.ts` | b | reading and writing: `storage/settings.ts` |
| 958 | `templates/applyTemplate.ts` | b | |
| 959-960 | `templates/templateLibrary.ts` | b | |
| 961-973 | `ui/TemplatesDialog.tsx` | d | |
| 974-976 | `templates/applyTemplate.ts` | b | commit and Toast: `editorActions` |
| 977-982 | `ui/TemplatesDialog.tsx` | d | |
| 983-987 | `templates/templateLibrary.ts` | b | file input: `ui/TemplatesDialog.tsx` |
| 989-990 | `export/exportSheet.ts` | a | |
| 991 | `export/saveFile.ts` | a | |
| 992-994 | `export/exportSheet.ts` | a | the select element: `ui/ExportDialog.tsx` |
| 995-1000 | `ui/ExportDialog.tsx` | d | |
| 1001-1003 | `editor/exportedFiles.ts` | c | |
| 1004-1016 | `ui/ExportDialog.tsx` | d | share, ZIP, and names: `export/saveFile.ts`. The run number is not needed for old files, only to stop an older run |
| 1017-1021 | `ui/ImageViewer.tsx` | d | |
| 1022-1026 | `ui/ExportDialog.tsx` | d | |
| 1027-1037 | `ui/EdgeAllowanceDialog.tsx` | d | |
| 1038-1050 | `export/testSheets.ts` | a | |
| 1051 | `ui/EdgeAllowanceDialog.tsx` | d | |
| 1052-1068 | `export/testSheets.ts` | a | |
| 1069-1070 | `ui/ImageViewer.tsx` | d | |
| 1071-1073 | `ui/ExportDialog.tsx` | d | |
| 1074-1079 | `export/exportSheet.ts` | a | |
| 1080-1082 | `export/saveFile.ts` | a | The Claude path is not ported |
| 1083 | `ui/ProgressChip.tsx` | d | |
| 1084-1087 | `ui/ExportDialog.tsx` | d | |
| 1088-1089 | `ui/ImageViewer.tsx` | d | |
| 1091-1092 | `ui/App.tsx` | d | |
| 1094-1096 | `testing/testHook.ts` | c | |
| 1097-1103 | `editor/createEditor.ts` | c | reading: `storage` |
| 1104 | not ported | - | The Claude save path |

The HTML and CSS (lines 1 to 402) go to lane d: `styles.css` and the components. See [Theme tokens](#theme-tokens) and [CSS that stays plain CSS](#css-that-stays-plain-css).

Delete this table after the switch, in the pull request that removes the old app. Its line numbers mean nothing then.

## The store experiment

Done. The store is a plain object with listeners, read through `useSyncExternalStore`. Result: [spikes/editor-store](../spikes/editor-store/README.md). Decision: [ADR 0001](adr/0001-small-outside-store-for-the-editor.md).

## Where the product spec is behind the code

`specs/inlay/spec.html` describes Template version 3 and has no Tint, Fit Mode, or Borderless Print in its data model. It says that a new Project uses the Brother style. The code uses version 4 and `NEWSTYLE` (line 444). The spec also says that a Stretch starts past the limit. The code also stretches inside a Snap (line 724). The code wins.

## Decisions

No new ADR in this step. The choices that are hard to undo are already in the plan: saved data keeps its format, and drawing stays outside React state. The names and the module cuts can change in a pull request.
