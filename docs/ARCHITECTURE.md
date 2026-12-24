# Architecture

The modules of `apps/web/src`, their public functions, and who owns what. The words come from [CONTEXT.md](CONTEXT.md). The plan is in [specs/react-migration/spec.md](../specs/react-migration/spec.md). Old names are in [legacy-names.md](legacy-names.md). Line numbers point to `index.html` (v5.9).

Status: design for step 2 of the plan. No code exists yet. The store is still open, see [The store experiment](#the-store-experiment).

**After step 3 of the plan the signatures live in the code.** Step 3 copies each signature block into its file. The same pull request deletes the blocks here. This document then keeps only the text about them, so that the two cannot disagree.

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

A lane changes only its own folders. The files in `domain/` and the signatures below are the contract. No lane changes them alone. To let the lanes compile from the first day, step 3 of the plan adds each file that has a signature block below, with a body that throws "not implemented". It writes the files in `domain/` in full, because no lane owns them. A file with no signature block is private to its lane.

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

React is allowed in `ui`, in `main.tsx`, and in the one hook file `editor/useEditor.ts`. No other folder imports React.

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

```ts
// domain/types.ts
export type PhotoId = string;
export type SheetId = string;
export type TemplateId = string;

export type LayoutId =
  | 'g4' | 'one' | 'v2' | 'h2' | 'v3' | 't12' | 't21' | 'v4'
  | 'b13' | 'l13' | 'g6' | 'g8' | 'g9' | 'g12' | 'g16';
export type PaperSizeId = '4x6in' | '5x7in' | '6x8in' | '8x10in' | '6x6in' | 'a4' | 'story';
export type FitMode = 'fill' | 'fit';
export type RotationDeg = 0 | 90 | 180 | 270;

export interface Sides<T> { top: T; right: T; bottom: T; left: T }

/**
 * The type name gives the unit of all fields.
 * Nobody sets `unit`. It only makes the compiler refuse a rect or size of another unit.
 */
export interface PointCanvasPx { x: number; y: number; readonly unit?: 'canvasPx' }
export interface SizeCanvasPx { width: number; height: number; readonly unit?: 'canvasPx' }
export interface RectCanvasPx { x: number; y: number; width: number; height: number; readonly unit?: 'canvasPx' }
export interface SizePhotoPx { width: number; height: number; readonly unit?: 'photoPx' }
export interface RectLayoutFraction { x: number; y: number; width: number; height: number; readonly unit?: 'layoutFraction' }
/** All four fields count in sheet widths, also y and height. */
export interface RectSheetWidthFraction { x: number; y: number; width: number; height: number; readonly unit?: 'sheetWidthFraction' }

export interface PhotoTransform {
  offsetXCellFraction: number;
  offsetYCellFraction: number;
  zoomRatio: number;
  rotationDeg: RotationDeg;
  isFlippedHorizontally: boolean;
  isFlippedVertically: boolean;
  fitMode: FitMode;
}
export interface Cell extends PhotoTransform { photoId: PhotoId | null }
export interface Sheet { id: SheetId; layoutId: LayoutId; cells: readonly Cell[] }

export interface SheetStyle {
  paperSizeId: PaperSizeId;
  isLandscape: boolean;
  marginPercent: Sides<number>;
  spacingPercent: number;
  cornerRadiusPercent: number;
  backgroundColor: string;
  defaultFitMode: FitMode;
  isBorderlessPrint: boolean;
}
export type AdjustmentId = 'contrast' | 'brightness' | 'blackPoint' | 'saturation' | 'warmth' | 'tint';
/** Each level goes from -100 to 100. It has no unit. */
export type Adjustments = Readonly<Record<AdjustmentId, number>>;

export interface Project {
  sheets: readonly Sheet[];
  currentSheetIndex: number;
  sheetStyle: SheetStyle;
  adjustments: Adjustments;
}

export interface Photo {
  id: PhotoId;
  fileName: string;
  status: 'loading' | 'ready';
  /** null while the file loads. The file itself can be some pixels larger. All geometry uses this size. */
  sizePhotoPx: SizePhotoPx | null;
  /** null while the file loads, or when only the thumbnail survived. */
  file: Blob | null;
  thumbnailUrl: string | null;
}
/** Gives drawing code a picture for a Photo: preview, thumbnail, or full size. */
export interface PhotoSource {
  getPhoto(photoId: PhotoId): Photo | undefined;
  getImage(photoId: PhotoId): CanvasImageSource | null;
}

export interface EdgeAllowance { sidesMm: Sides<number>; isMeasured: boolean }

export interface Template {
  id: TemplateId;
  name: string;
  layoutId: LayoutId;
  sheetStyle: SheetStyle;
  adjustments: Adjustments;
  /**
   * Empty in both Built-in Templates. Then each Cell gets the Fit Mode of the Template.
   * A Cell whose Fit Mode changes also goes back to Zoom 1 and Offset 0. The rest stays.
   */
  photoTransforms: readonly PhotoTransform[];
  isBuiltIn: boolean;
  isEdited: boolean;
  /** ISO 8601. Never shown. Kept so that a save does not lose it. null in the original Built-in Templates. */
  updatedAt: string | null;
}
```

```ts
// domain/catalog.ts
import type { AdjustmentId, Adjustments, EdgeAllowance, LayoutId, PaperSizeId, RectLayoutFraction, SheetStyle, Template } from './types';

export interface Layout { id: LayoutId; name: string; cellRectsLayoutFraction: readonly RectLayoutFraction[] }
export interface PaperSize {
  id: PaperSizeId;
  ratioLabel: string;
  name: string;
  portraitWidthMm: number;
  portraitHeightMm: number;
  /** Only Story has it. Other papers get their pixels from the dpi. */
  portraitExportWidthCanvasPx: number | null;
}
export const LAYOUTS: readonly Layout[];
export const PAPER_SIZES: readonly PaperSize[];
/** An unknown id gives "Grid of 4". */
export function getLayout(layoutId: LayoutId): Layout;
export const ADJUSTMENT_IDS: readonly AdjustmentId[];
export const NEUTRAL_ADJUSTMENTS: Adjustments;
export const NEW_PROJECT_SHEET_STYLE: SheetStyle;
export const BUILT_IN_TEMPLATES: readonly Template[];
export const STANDARD_EDGE_ALLOWANCE: EdgeAllowance;
export const MAX_SHEET_COUNT: number;
export const MAX_PHOTO_SIDE_PHOTO_PX: number;
```

```ts
// domain/paper.ts
import type { PaperSizeId, SheetStyle } from './types';
import type { PaperSize } from './catalog';

type Paper = Pick<SheetStyle, 'paperSizeId' | 'isLandscape'>;
/** An unknown id gives 4x6 in. */
export function getPaperSize(paperSizeId: PaperSizeId): PaperSize;
export function getPaperWidthMm(paper: Paper): number;
export function getHeightToWidthRatio(paper: Paper): number;
export function sheetPercentToMm(valuePercent: number, paperWidthMm: number): number;
export function mmToSheetPercent(valueMm: number, paperWidthMm: number): number;
```

```ts
// domain/project.ts
import type { Cell, FitMode, LayoutId, PhotoTransform, Project, Sheet } from './types';

export function createId(prefix: 's' | 'i' | 't'): string;
export function createProject(): Project;
export function createSheet(layoutId: LayoutId, fitMode: FitMode): Sheet;
/** An empty Cell with Zoom 1, Offset 0, no rotation, and no flips. */
export function createCell(fitMode: FitMode): Cell;
/** Removes the Photo. Keeps only the Fit Mode of the Cell. */
export function emptyCell(cell: Cell): Cell;
export function getPhotoTransform(cell: Cell): PhotoTransform;
/** Moves the filled Cells, in order, to the front of a new Layout. Extra Photos drop out. */
export function refillLayout(cells: readonly Cell[], layoutId: LayoutId, fitMode: FitMode): readonly Cell[];
export function hasPhotos(sheet: Sheet): boolean;
export function getCurrentSheet(project: Project): Sheet;
```

`domain/numbers.ts` has `clampNumber(value, min, max)`. Nothing else goes there without a second user.

## Lane a: geometry, drawing, export

### geometry

Pure functions. No canvas, no browser, no React. Unit tests with Vitest.

```ts
// geometry/sheetGeometry.ts
import type { EdgeAllowance, LayoutId, PointCanvasPx, RectCanvasPx, SheetStyle, Sides, SizeCanvasPx } from '../domain/types';

export interface CellRect extends RectCanvasPx {
  /** Set only for Borderless Print, when the Cell touches the sheet edge. */
  coverRect: RectCanvasPx | null;
  sheetEdgesTouched: Sides<boolean>;
}

export function getCellRects(
  canvasSize: SizeCanvasPx, layoutId: LayoutId, sheetStyle: SheetStyle, edgeAllowance: EdgeAllowance,
): readonly CellRect[];
/** null when the Sheet does not print borderless. */
export function getPrintArea(
  canvasSize: SizeCanvasPx, sheetStyle: SheetStyle, edgeAllowance: EdgeAllowance,
): RectCanvasPx | null;
export function getCellIndexAtPoint(cellRects: readonly CellRect[], point: PointCanvasPx): number | null;
```

```ts
// geometry/photoGeometry.ts
import type { PhotoSource, PhotoTransform, Sheet, SizePhotoPx } from '../domain/types';
import type { CellRect } from './sheetGeometry';

export interface PhotoMeasure {
  canvasPxPerPhotoPx: number;
  offsetLimitXCellFraction: number;
  offsetLimitYCellFraction: number;
  isAtLeastCellWidth: boolean;
  isAtLeastCellHeight: boolean;
  /** Draw Scale in Fill divided by Draw Scale in Fit. 1 means both look the same. */
  fillToFitRatio: number;
}
export type AlignTarget =
  | 'topLeft' | 'top' | 'topRight' | 'left' | 'center' | 'right'
  | 'bottomLeft' | 'bottom' | 'bottomRight' | 'centerHorizontally' | 'centerVertically';

export function measurePhotoInCell(photoSize: SizePhotoPx, transform: PhotoTransform, cellRect: CellRect): PhotoMeasure;
export function clampOffset(transform: PhotoTransform, measure: PhotoMeasure): PhotoTransform;
/** Returns the same Sheet object when nothing changed. Skips Photos with no size yet. */
export function clampSheetOffsets(sheet: Sheet, cellRects: readonly CellRect[], photos: PhotoSource): Sheet;
export function getAlignedTransform(transform: PhotoTransform, measure: PhotoMeasure, target: AlignTarget): PhotoTransform;
```

```ts
// geometry/snapping.ts
import type { PointCanvasPx } from '../domain/types';
import type { CellRect } from './sheetGeometry';
import type { PhotoMeasure } from './photoGeometry';

export interface SnapGuide { axis: 'x' | 'y'; positionCanvasPx: number }
export interface OffsetSnap {
  offsetXCellFraction: number;
  offsetYCellFraction: number;
  guides: readonly SnapGuide[];
}
export function snapOffset(input: {
  rawOffsetXCellFraction: number;
  rawOffsetYCellFraction: number;
  measure: PhotoMeasure;
  cellRect: CellRect;
  snapDistanceCanvasPx: number;
}): OffsetSnap;
export function snapZoom(zoomRatio: number): number;
/** Gives the Stretch for "raw Offset minus shown Offset". This is not 0 inside a Snap either. */
export function getOffsetStretchCellFraction(rawMinusShownCellFraction: number): number;
/** Only for a raw Zoom below 1. A raw Zoom above 6 has no Stretch. */
export function getStretchedZoomRatio(rawZoomRatio: number): number;
export function getDistanceCanvasPx(a: PointCanvasPx, b: PointCanvasPx): number;
```

### drawing

```ts
// drawing/drawSheet.ts
import type { Adjustments, EdgeAllowance, PhotoSource, RectCanvasPx, Sheet, SheetStyle } from '../domain/types';

export interface SheetDrawInput {
  sheet: Sheet;
  sheetStyle: SheetStyle;
  adjustments: Adjustments;
  edgeAllowance: EdgeAllowance;
  photos: PhotoSource;
}
/** Draws a finished Sheet: thumbnail or export. Returns the Sheet with the Offsets it drew. */
export function drawSheet(canvas: HTMLCanvasElement, input: SheetDrawInput, printArea: RectCanvasPx | null): Sheet;
```

```ts
// drawing/adjustPixels.ts
import type { Adjustments } from '../domain/types';
/** Changes the pixels of the canvas in place. Does nothing when every level is 0. */
export function adjustPixels(context: CanvasRenderingContext2D, adjustments: Adjustments): void;
```

```ts
// drawing/cellAnimations.ts
import type { PhotoId, PhotoTransform, RectSheetWidthFraction, SheetId } from '../domain/types';

export interface CellAnimations {
  moveCell(sheetId: SheetId, cellIndex: number, fromRect: RectSheetWidthFraction, durationMs: number): void;
  fadeInCell(sheetId: SheetId, cellIndex: number, durationMs: number): void;
  /** The Cell stays hidden until markPhotoReady() is called for the Photo. */
  fadeInCellWhenPhotoReady(sheetId: SheetId, cellIndex: number, photoId: PhotoId, durationMs: number): void;
  markPhotoReady(photoId: PhotoId): void;
  changePhotoTransform(sheetId: SheetId, cellIndex: number, from: PhotoTransform, durationMs: number): void;
  clear(): void;
}
export function createCellAnimations(): CellAnimations;
```

The Preview reads the running animations through functions that only `drawing/` uses. A move and a fade of one Cell share one place, so the new one replaces the old one. A change of a Photo Transform has its own place.

```ts
// drawing/sheetPreview.ts
import type { Sheet, SizeCanvasPx } from '../domain/types';
import type { SnapGuide } from '../geometry/snapping';
import type { CellAnimations } from './cellAnimations';
import type { SheetDrawInput } from './drawSheet';

/** Only drawn. Never saved. */
export interface Stretch {
  cellIndex: number;
  /** Added to the saved Offset. */
  offsetXCellFraction: number;
  /** Added to the saved Offset. */
  offsetYCellFraction: number;
  /** Drawn in place of the saved Zoom. null: the Zoom is not stretched. */
  zoomRatio: number | null;
}
export interface GestureOverlay {
  stretch: Stretch | null;
  snapGuides: readonly SnapGuide[];
  snapGuidesShownAtMs: number;
}
export interface PreviewScene extends SheetDrawInput {
  selectedCellIndex: number | null;
  selectedAtMs: number;
  isSwapMode: boolean;
  isShowingOriginal: boolean;
  gestureOverlay: GestureOverlay;
}
export interface SheetPreview {
  /** Many calls before the next animation frame make one draw. */
  requestDraw(): void;
  startCrossfade(durationMs: number): void;
  /** A new size draws and clamps at once, because a canvas is empty after a size change. The same size only asks for a draw. */
  setCanvasSize(size: SizeCanvasPx): void;
  getCanvasSize(): SizeCanvasPx;
  destroy(): void;
}
export function createSheetPreview(options: {
  canvas: HTMLCanvasElement;
  animations: CellAnimations;
  getScene: () => PreviewScene;
  onSheetClamped: (drawnSheet: Sheet, clampedSheet: Sheet) => void;
}): SheetPreview;
```

`drawing/motion.ts` has `isMotionReduced(): boolean` and `easeOutCubic(progressRatio: number): number`.

### export

```ts
// export/exportSheet.ts
import type { Project, PhotoSource, Sheet, SheetStyle } from '../domain/types';
import type { SheetDrawInput } from '../drawing/drawSheet';

export type ExportFormat = 'jpg' | 'png';
export interface ExportSize { widthCanvasPx: number; heightCanvasPx: number; fileDpi: 300 | 600; label: string }
export interface ExportSettings { size: ExportSize; format: ExportFormat }

/** Two sizes: Standard or 300 dpi, and Double or 600 dpi. */
export function getExportSizes(sheetStyle: SheetStyle): readonly [ExportSize, ExportSize];
/** Sheets with at least one loaded Photo. */
export function getExportableSheets(project: Project, photos: PhotoSource): readonly Sheet[];
/** JPEG quality is 0.95. input.photos must give full-size images. The caller writes clampedSheet to the store. */
export function exportSheet(input: SheetDrawInput, settings: ExportSettings): Promise<{ file: Blob; clampedSheet: Sheet }>;
export function setJpegDpi(jpegFile: Blob, dpi: number): Promise<Blob>;
```

```ts
// export/saveFile.ts
import type { ExportFormat } from './exportSheet';

/** Starts a normal browser download. The browser does not tell the page if the user canceled it. */
export function saveFile(file: Blob, fileName: string): void;
export function canShareFiles(): boolean;
/** Must be called directly from a tap. */
export function shareFiles(files: readonly File[]): Promise<'shared' | 'canceled' | 'failed'>;
export function createZipFile(files: ReadonlyMap<string, Blob>): Promise<Blob>;
/** inlay-YYYYMMDD-HHMM.jpg, or inlay-YYYYMMDD-HHMM-01.jpg with a number. */
export function getExportFileName(date: Date, format: ExportFormat | 'zip', sheetNumber?: number): string;
/** inlay-01.jpg. The files inside a ZIP have no date. */
export function getZipEntryName(format: ExportFormat, sheetNumber: number): string;
```

```ts
// export/testSheets.ts
import type { Adjustments } from '../domain/types';
export function createEdgeTestSheet(): Promise<Blob>;
export function createColorTestSheet(templateName: string, adjustments: Adjustments, date: Date): Promise<Blob>;
```

## Lane b: storage, photos, templates

### storage

```ts
// storage/legacyFormat.ts
import type { EdgeAllowance, Project, SheetStyle, Template } from '../domain/types';

/** The only file that knows ox, s, fx, m, gap, bl and the other old names. Reads every old format. */
export function readSavedProject(saved: unknown): Project | null;
export function toSavedProject(project: Project): unknown;
export function readSavedSheetStyle(saved: unknown): SheetStyle;
/** null when the name is not text or the Layout is unknown. */
export function readSavedTemplate(saved: unknown): Template | null;
export function toSavedTemplate(template: Template): unknown;
export function readSavedEdgeAllowance(saved: unknown): EdgeAllowance;
export function toSavedEdgeAllowance(edgeAllowance: EdgeAllowance, measuredAt: Date): unknown;
```

```ts
// storage/projectStorage.ts
import type { Photo, Project } from '../domain/types';

export interface ProjectStorage {
  loadProject(): Promise<Project | null>;
  saveProject(project: Project): Promise<void>;
  /** Also saves each old Blob record again as ArrayBuffer. No caller can see which ones they were. */
  loadPhotos(): Promise<readonly Photo[]>;
  savePhoto(photo: Photo): Promise<void>;
  clear(): Promise<void>;
}
/** Always resolves. Without IndexedDB, loads give nothing and saves do nothing. */
export function openProjectStorage(): Promise<ProjectStorage>;
```

```ts
// storage/autosave.ts
import type { Project } from '../domain/types';

export interface Autosave { schedule(): void; cancel(): void }
/** Reads the Project when the delay ends, not when schedule() is called. */
export function createAutosave(options: {
  getProject: () => Project;
  saveProject: (project: Project) => Promise<void>;
  onFirstFailure: () => void;
}): Autosave;
```

```ts
// storage/settings.ts
import type { EdgeAllowance, Template } from '../domain/types';

export function loadEdgeAllowance(): EdgeAllowance;
export function saveEdgeAllowance(edgeAllowance: EdgeAllowance): boolean;
export function loadIsToolbarCollapsed(): boolean;
export function saveIsToolbarCollapsed(isCollapsed: boolean): void;
/** True only the first time in this browser. */
export function claimDragHint(): boolean;
export function loadUserTemplates(): readonly Template[];
export function saveUserTemplates(templates: readonly Template[]): boolean;
export function loadEditedBuiltInTemplates(): readonly Template[];
export function saveEditedBuiltInTemplates(templates: readonly Template[]): boolean;
```

The save functions return `false` when the browser refuses. The caller shows the Toast.

### photos

```ts
// photos/photoLibrary.ts
import type { Photo, PhotoId, PhotoSource } from '../domain/types';

export interface PhotoLibrary {
  getPhoto(photoId: PhotoId): Photo | undefined;
  getReadyPhotos(): readonly Photo[];
  /** Makes a Photo with status 'loading', so its Cell can be taken at once. */
  reservePhoto(fileName: string): PhotoId;
  /** Decodes, shrinks, and fills a reserved Photo. Rejects and removes it when the file is not readable. */
  loadPhotoFile(photoId: PhotoId, file: File): Promise<Photo>;
  /** Draws the four Samples and adds them to the Photo Library. It places none of them. */
  createSamplePhotos(): Promise<readonly Photo[]>;
  restorePhotos(photos: readonly Photo[]): void;
  clear(): void;
  /** Preview Bitmap, or the thumbnail until the bitmap is ready. */
  previewSource: PhotoSource;
  thumbnailSource: PhotoSource;
  /** Decodes each file and resizes it to its sizePhotoPx. Call close() after the export to free memory. */
  openFullSizeSource(photoIds: readonly PhotoId[]): Promise<PhotoSource & { close(): void }>;
}
export function createPhotoLibrary(options: {
  /** A Photo was added, loaded, or removed, or a thumbnail is ready to draw. */
  onPhotosChanged: () => void;
  onPreviewBitmapReady: () => void;
}): PhotoLibrary;
```

`createEditor` connects both callbacks. Each one asks for a draw of the Preview. `onPhotosChanged` also raises `photoLibraryRevision` in the store, so the Sheet Strip and the Photos tab know about it. After a reload the thumbnails are ready later than the Project, and nothing else tells the UI.

`photos/photoFiles.ts` and `photos/samplePhotos.ts` are used only by the Photo Library. They have no public contract.

```ts
// photos/placePhotos.ts
import type { PhotoId, Project, SheetId } from '../domain/types';

export interface PlacedPhoto { photoId: PhotoId; sheetId: SheetId; cellIndex: number }
export interface PlacePhotosResult {
  project: Project;
  placedPhotos: readonly PlacedPhoto[];
  addedSheetCount: number;
  /** Photos that found no Cell because the Project has 24 Sheets. */
  unplacedPhotoCount: number;
}
/** Pure. The caller starts the fades and shows the Toast. */
export function placePhotos(project: Project, photoIds: readonly PhotoId[], options: {
  firstCellIndex: number;
  isReplacingFirstCell: boolean;
}): PlacePhotosResult;
```

### templates

```ts
// templates/templateLibrary.ts
import type { Template, TemplateId } from '../domain/types';

export interface TemplateLibrary {
  /** Built-in Templates first, edited ones in their edited form. */
  getTemplates(): readonly Template[];
  /** Adds, or replaces the one with the same id. Returns false when the browser refuses. */
  saveTemplate(template: Template): boolean;
  /** Deletes a user Template. A Built-in Template goes back to its original. */
  removeTemplate(templateId: TemplateId): boolean;
  /** Only the user's own Templates, in the old JSON format. */
  createTemplatesFile(): Blob;
  /** Rejects when the file holds no valid Template. */
  importFile(file: File): Promise<{ importedCount: number }>;
}
export function createTemplateLibrary(): TemplateLibrary;
```

```ts
// templates/applyTemplate.ts
import type { Project, Template, TemplateId } from '../domain/types';
export function createTemplate(name: string, project: Project, templateId?: TemplateId): Template;
export function applyTemplateToProject(project: Project, template: Template): Project;
```

## Lane c: store, actions, gestures

### editor

**Tab and Photo Editing.** The old app had one value for both. Selecting a Cell from any Tab starts Photo Editing with the Zoom tool. Leaving it with Done, Escape, Undo, or a change of Sheet always shows the Layout tab, not the Tab from before. So `selectCell()` sets `activeTab` to `'layout'` when Photo Editing starts.

The store interface is the same for both options of the experiment. The other modules see only this.

```ts
// editor/editorStore.ts
import type { AdjustmentId, Project, Sheet } from '../domain/types';

export type TabId = 'layout' | 'frame' | 'adjust' | 'photos';
export type FrameToolId = 'margin' | 'spacing' | 'cornerRadius' | 'background';
export type PhotoToolId = 'zoom' | 'fit' | 'center' | 'align';
export type MarginSidesId = 'all' | 'topAndBottom' | 'leftAndRight' | 'top' | 'bottom' | 'left' | 'right';

export interface EditorUiState {
  activeTab: TabId;
  frameTool: FrameToolId;
  marginSides: MarginSidesId;
  adjustmentTool: AdjustmentId;
  photoTool: PhotoToolId;
  selectedCellIndex: number | null;
  selectedAtMs: number;
  isEditingPhoto: boolean;
  isSwapMode: boolean;
  isShowingOriginal: boolean;
  isToolbarCollapsed: boolean;
  photosToLoadCount: number;
  photosLoadedCount: number;
  /** Goes up when Photos or thumbnails change. Only createEditor raises it. */
  photoLibraryRevision: number;
}
export interface EditorState extends EditorUiState {
  project: Project;
  /** Goes up with each commit that adds a History Step, and with undo, redo, and openProject. */
  commitCount: number;
  canUndo: boolean;
  canRedo: boolean;
}
export interface EditorStore {
  /** The newest state, also in the middle of a drag. Never changed in place. */
  getState(): EditorState;
  subscribe(listener: () => void): () => void;
  /** Changes the Project now. Undo does not know it until commitChange(). */
  changeProject(change: (project: Project) => Project): void;
  changeUi(changes: Partial<EditorUiState>): void;
  /** Adds a History Step, unless the Project has equal content to the last step. A new object with the same values is equal. */
  commitChange(): void;
  /** Only editorActions calls undo() and redo(). The UI uses the actions, because they also resize. */
  undo(): void;
  redo(): void;
  /** For New project. Clears the history, makes the first step, and calls onSaveNeeded. */
  openProject(project: Project): void;
  /** See "The offset clamp". No History Step, no Autosave. Ignored when drawnSheet is no longer in the Project. */
  applyClampedSheet(drawnSheet: Sheet, clampedSheet: Sheet): void;
}
export function createEditorStore(options: {
  /** Shown while the saved Project loads. It makes no History Step. */
  initialProject: Project;
  /** Called by a commit that added a step, and by undo, redo, and openProject. */
  onSaveNeeded: () => void;
}): EditorStore;
```

```ts
// editor/useEditor.ts
import type { Context } from 'react';
import type { Editor } from './createEditor';
import type { EditorState } from './editorStore';

/** main.tsx gives the Editor object here. */
export const EditorContext: Context<Editor | null>;
/** Throws when there is no EditorContext around the component. */
export function useEditor(): Editor;
/** The only React hook for editor state. A component renders again only when the selected value changes. */
export function useEditorState<Value>(select: (state: EditorState) => Value): Value;
```

`editor/projectChanges.ts` holds pure functions from Project to Project: change Layout, swap Cells, set Fit Mode for one or all, rotate, flip, add, duplicate, move, delete, and clear a Sheet, set Paper Size. They have no public contract outside `editor/`.

```ts
// editor/editorActions.ts
import type { FitMode, LayoutId, PaperSizeId, PhotoId, Template, TemplateId } from '../domain/types';
import type { AlignTarget } from '../geometry/photoGeometry';

/**
 * What a user can do that needs more than one module.
 * Each one commits, except selectCell, goToSheet, undo, redo, setZoom, setIsShowingOriginal, and saveTemplateFromSheet.
 */
export interface EditorActions {
  /** Saves each Photo with savePhoto(). A cellIndex past the last Cell places on a new Sheet. */
  addPhotos(files: readonly File[], target: { cellIndex: number; isReplacing: boolean }): Promise<void>;
  /** Empties the Current Sheet, places the four Samples, and saves them. */
  addSamplePhotos(): Promise<void>;
  /** Puts a Photo from the Photo Library into the Selected Cell or the first empty Cell. */
  placeLibraryPhoto(photoId: PhotoId): void;
  removePhoto(cellIndex: number): void;
  selectCell(cellIndex: number | null): void;
  swapCells(firstCellIndex: number, secondCellIndex: number): void;
  setLayout(layoutId: LayoutId): void;
  setPaper(paper: { paperSizeId?: PaperSizeId; isLandscape?: boolean }): void;
  setFitMode(cellIndex: number, fitMode: FitMode): void;
  setFitModeForAllCells(fitMode: FitMode): void;
  /** For the Zoom Ruler. Snaps and clamps. No commit: the Ruler commits when it stops. */
  setZoom(zoomRatio: number): void;
  alignPhoto(target: AlignTarget): void;
  centerPhoto(): void;
  rotatePhoto(): void;
  flipPhoto(direction: 'horizontal' | 'vertical'): void;
  /** Makes no History Step, but starts the Autosave. Plays the slide. */
  goToSheet(sheetIndex: number): void;
  addSheet(): void;
  duplicateSheet(): void;
  moveSheet(direction: 'left' | 'right'): void;
  deleteSheet(): void;
  clearSheet(): void;
  applyTemplate(template: Template): void;
  /** With templateId it replaces that Template. Returns false when the browser refuses. */
  saveTemplateFromSheet(name: string, templateId?: TemplateId): boolean;
  /** For the button and for the key. Starts a crossfade of 120 ms. */
  setIsShowingOriginal(isShowing: boolean): void;
  startNewProject(): Promise<void>;
  undo(): void;
  redo(): void;
}
```

```ts
// editor/canvasGestures.ts
import type { EdgeAllowance, PhotoSource, PointCanvasPx } from '../domain/types';
import type { CellAnimations } from '../drawing/cellAnimations';
import type { GestureOverlay } from '../drawing/sheetPreview';
import type { ToastAction } from './createEditor';
import type { EditorActions } from './editorActions';
import type { EditorStore } from './editorStore';

export interface CanvasGestures { getOverlay(): GestureOverlay; destroy(): void }
/** Adds plain DOM listeners, because React makes the wheel listener passive. */
export function attachCanvasGestures(options: {
  canvas: HTMLCanvasElement;
  store: EditorStore;
  actions: EditorActions;
  photos: PhotoSource;
  getEdgeAllowance: () => EdgeAllowance;
  animations: CellAnimations;
  requestDraw: () => void;
  onEmptyCellTap: (cellIndex: number) => void;
  showToast: (message: string, action?: ToastAction) => void;
}): CanvasGestures;
/** Also for files that the user drops on the Stage. */
export function toCanvasPoint(canvas: HTMLCanvasElement, event: { clientX: number; clientY: number }): PointCanvasPx;
```

```ts
// editor/keyboardShortcuts.ts
import type { PhotoSource } from '../domain/types';
import type { EditorActions } from './editorActions';
import type { EditorStore } from './editorStore';

/** Window listeners for \, F, Undo, Redo, and Escape. Returns the function that removes them. */
export function attachKeyboardShortcuts(options: {
  store: EditorStore;
  actions: EditorActions;
  photos: PhotoSource;
  closeTopLayer: () => boolean;
  hasOpenDialog: () => boolean;
}): () => void;
```

**Escape has one owner: this file.** It calls `closeTopLayer()`. When that returns false, it clears the selection. `closeTopLayer()` closes one thing: the menu, or the Image Viewer, or the top Dialog. The Radix parts listen for Escape too, so each of them gets `onEscapeKeyDown={(event) => event.preventDefault()}`. Then one key press closes one thing.

`editor/createEditor.ts` makes the objects of all lanes, connects them, and loads the saved Project. It is the only place that knows all modules.

```ts
// editor/createEditor.ts
import type { EdgeAllowance, Sheet, SizeCanvasPx } from '../domain/types';
import type { ExportSettings } from '../export/exportSheet';
import type { PhotoLibrary } from '../photos/photoLibrary';
import type { TemplateLibrary } from '../templates/templateLibrary';
import type { EditorActions } from './editorActions';
import type { EditorStore } from './editorStore';

export interface ToastAction { label: string; run: () => void }
/** What the Stage in ui/ gives to the editor. */
export interface StageParts {
  canvas: HTMLCanvasElement;
  /**
   * Sizes the box around the canvas to the window now, and returns the size the canvas must get.
   * Reads the Paper Size from store.getState(), because React has not rendered yet.
   * 'paperChange' also plays the short size animation.
   */
  resizeSheetToStage: (motion: 'none' | 'paperChange') => SizeCanvasPx;
  playSheetSlide: (direction: 'toNext' | 'toPrevious') => void;
  onEmptyCellTap: (cellIndex: number) => void;
}
export interface Editor {
  store: EditorStore;
  actions: EditorActions;
  photoLibrary: PhotoLibrary;
  templateLibrary: TemplateLibrary;
  getEdgeAllowance(): EdgeAllowance;
  /** Forgets the exported files and draws again. Returns false when the browser refuses. */
  setEdgeAllowance(edgeAllowance: EdgeAllowance): boolean;
  /** Starts the Preview and the gestures. Returns the function that stops them. */
  attachStage(stage: StageParts): () => void;
  /** Calls resizeSheetToStage() and gives the result to the Preview. For the ResizeObserver. The actions use it too. */
  resizeStage(): void;
  /** Size of the preview canvas. 0 × 0 before attachStage(). */
  getCanvasSize(): SizeCanvasPx;
  /** Asks for a new draw of the Preview. */
  requestDraw(): void;
  startCrossfade(durationMs: number): void;
  /** Exports the Sheet, or gives the file from before when nothing changed. */
  getExportedFile(sheet: Sheet, settings: ExportSettings): Promise<Blob>;
}
/** Returns at once with an empty Project. The saved one shows when it is loaded. */
export function createEditor(options: {
  showToast: (message: string, action?: ToastAction) => void;
  /** Closes the menu, or the Image Viewer, or the top Dialog. False when nothing was open. */
  closeTopLayer: () => boolean;
  /** Only a Dialog counts. A menu and the Image Viewer do not. */
  hasOpenDialog: () => boolean;
}): Editor;
```

**Start.** `createEditor` loads the Photos, then the Project. It changes the Project, commits, and resizes, in this order. With no saved Project it only commits. Both start the Autosave, as before. So a user who changed something before the load ended can still undo to it.

**Exported files.** `getExportedFile()` does all of the old `blobFor()`: look for a file with the same content, open the full-size source, call `exportSheet()`, write the clamp, close the source, and keep the file under the clamped Sheet. It keeps one file for each Sheet. A file is old when the Sheet, the Sheet Style, the Adjustments, the size, or the format changes, and with Borderless Print also when the Edge Allowance changes.

**The system share dialog** opens only directly after a tap. So `ExportDialog` calls `getExportedFile()` for all Sheets first and keeps the files. It does this again when `commitCount`, the settings, or the Edge Allowance change, and the button is off meanwhile. The tap only calls `shareFiles()`. There is no `await` before it.

### testing

```ts
// testing/testHook.ts
import type { Editor } from '../editor/createEditor';
/** Adds window.__inlay, only when the address has ?test. Not for app code. */
export function installTestHook(editor: Editor): void;
```

It gives the parity tests the state, the Cell rects, and the exported file, in glossary names. The `new` test adapter reads it.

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

```ts
// ui/Ruler.tsx, props only
export interface RulerProps {
  name: string;
  value: number;
  minValue: number;
  maxValue: number;
  stepValue: number;
  defaultValue: number;
  /** null: the needle does not stop anywhere. */
  detentValue: number | null;
  labelledValues: readonly number[];
  /** null: the Ruler picks a width for its range. */
  cssPxPerValue: number | null;
  formatValue: (value: number) => string;
  /** For the plus and minus buttons and the Number Pad, which show another unit such as mm. */
  typedInput: {
    unitLabel: string;
    decimalCount: number;
    buttonStep: number;
    toTyped: (value: number) => number;
    fromTyped: (typedValue: number) => number;
  };
  onChange: (value: number) => void;
  onCommit: () => void;
}
```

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
- **Toast above a Dialog:** an open Dialog turns off taps outside it. The Toast needs `pointer-events: auto`, and `onPointerDownOutside` of the Dialog must ignore a tap on the Toast. Or "Undo" after deleting a Template cannot work.
- **Focus when a Dialog opens:** move it to the Dialog itself, with no outline. The Radix default is the first control, and that can show a focus ring that the old app did not show.
- Focus inside a Dialog and arrow keys in a menu are new. They go on the list of known differences.
- Remove all `dark:` classes and the animation classes from the copied files. The tokens and the old keyframes do this work.

### Theme tokens

The old CSS variables become Tailwind 4 theme tokens. A plain variable on `:root` holds both colors with `light-dark()`. `@theme inline` makes the utility classes from it, as the docs of [Tailwind](https://tailwindcss.com/docs/theme#referencing-other-variables) and [shadcn/ui](https://ui.shadcn.com/docs/theming#adding-new-tokens) show.

```css
/* styles.css, start of the file */
@import 'tailwindcss';

:root {
  /* light-dark() reads this. The browser follows the system. */
  color-scheme: light dark;
  --surface: light-dark(#ece6db, #161513);
  --surface-raised: light-dark(#f8f4ed, #22201d);
  /* ... */
}
@theme {
  --color-*: initial; /* No Tailwind color can slip in. */
  --breakpoint-*: initial;
  --breakpoint-wide: 1024px;
}
@theme inline {
  --color-surface: var(--surface);
  --color-surface-raised: var(--surface-raised);
  /* ... */
}
```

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

The plan asks: `useReducer`, or a small store with `useSyncExternalStore`? This is the setup. It is small on purpose: one browser and one light scene are enough for this choice. It goes in `spikes/editor-store/` with its result.

**Two options, one interface.** Both give the `EditorStore` interface above.

- **A, `useReducer`:** the reducer runs in a root component. An outside copy of the newest state serves `getState()`, because gestures and the draw loop read state between renders. React does not allow writing a ref while it renders, so the wrapper around `dispatch` updates the copy.
- **B, small store:** a plain object with listeners. `useEditor` uses `useSyncExternalStore`.

**The same in both:** a copy of the old geometry and drawing code, the Preview loop, the gestures, and real React parts that listen: top bar, Tool Keys, Ruler, and Sheet Strip.

**Scene:** Grid of 4 on 4×6 paper, 4 Photos of 1500 × 1000 photo pixels, two Sheets, all Adjustments 0, one Selected Cell with Zoom 2. The old code reads every pixel when an Adjustment is not 0, and that would hide the cost of the store. Wait for all Preview Bitmaps before the start.

| Run | Why |
|---|---|
| Drag for 5 s | Frame time and the clamp. In a Drag, the old app changes no text |
| Zoom on the Ruler for 5 s | Here the UI changes with each move |

**Compare:** A, B, and the old app as the reference. Five runs of each in Chromium, in mixed order, production build, same window size.

**Measure:** React commits (`Profiler`, in a profiling build), time between frames (median and 95th percentile), and long tasks where the browser reports them.

**Choose:** the simpler one, unless it is slower than the old app. Fix two words before the run:

- "Simpler" is A when it needs no more code outside React than B. Count the lines of the store, the hook, and the wrapper. React docs prefer built-in state when it is possible.
- "Slower" means: the median of the 95th percentile over five runs is above the highest of the five runs of the old app.

Also check that Strict Mode adds no second History Step, and that a clamp in the draw loop does not make React render in each frame.

## Where the product spec is behind the code

`specs/inlay/spec.html` describes Template version 3 and has no Tint, Fit Mode, or Borderless Print in its data model. It says that a new Project uses the Brother style. The code uses version 4 and `NEWSTYLE` (line 444). The spec also says that a Stretch starts past the limit. The code also stretches inside a Snap (line 724). The code wins.

## Decisions

No new ADR in this step. The choices that are hard to undo are already in the plan: saved data keeps its format, and drawing stays outside React state. The names and the module cuts can change in a pull request.
