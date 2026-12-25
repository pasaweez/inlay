import { MAX_SHEET_COUNT } from '../domain/catalog.ts';
import {
  createProject,
  createSheet,
  getCurrentSheet,
  getPhotoTransform,
  hasPhotos,
} from '../domain/project.ts';
import type {
  Cell,
  FitMode,
  LayoutId,
  PaperSizeId,
  Photo,
  PhotoId,
  RectSheetWidthFraction,
  Template,
  TemplateId,
} from '../domain/types.ts';
import type { CellAnimations } from '../drawing/cellAnimations.ts';
import { isMotionReduced } from '../drawing/motion.ts';
import type { AlignTarget } from '../geometry/photoGeometry.ts';
import { snapZoom } from '../geometry/snapping.ts';
import type { PhotoLibrary } from '../photos/photoLibrary.ts';
import { placePhotos, type PlacedPhoto } from '../photos/placePhotos.ts';
import { claimDragHint } from '../storage/settings.ts';
import {
  applyTemplateToProject,
  createTemplate,
} from '../templates/applyTemplate.ts';
import type { TemplateLibrary } from '../templates/templateLibrary.ts';
import type { ToastAction } from './createEditor.ts';
import {
  getReadyPhotoCell,
  leavePhotoEditing,
  type EditorStore,
} from './editorStore.ts';
import * as changes from './projectChanges.ts';

/**
 * What a user can do that needs more than one module.
 * Each one commits, except selectCell, goToSheet, undo, redo, setZoom, setIsShowingOriginal, and saveTemplateFromSheet.
 */
export interface EditorActions {
  /** Saves each Photo with savePhoto(). A cellIndex past the last Cell places on a new Sheet. */
  addPhotos(
    files: readonly File[],
    target: { cellIndex: number; isReplacing: boolean },
  ): Promise<void>;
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

/** What the actions need from the rest of the Editor. */
export interface ActionContext {
  store: EditorStore;
  photoLibrary: PhotoLibrary;
  templateLibrary: TemplateLibrary;
  animations: CellAnimations;
  /** Canvas size and Edge Allowance of the Preview now. */
  getPreviewGeometry: () => changes.PreviewGeometry;
  requestDraw: () => void;
  startCrossfade: (durationMs: number) => void;
  resizeStage: (motion: 'none' | 'paperChange') => void;
  playSheetSlide: (direction: 'toNext' | 'toPrevious') => void;
  showToast: (message: string, action?: ToastAction) => void;
  savePhoto: (photo: Photo) => void;
  /** Deletes the saved Project and Photos. Autosave may write again after this. */
  clearStorage: () => Promise<void>;
  /** For a change that makes no History Step but must be saved. */
  scheduleSave: () => void;
}

export function createEditorActions(context: ActionContext): EditorActions {
  const sheetActions = createSheetActions(context);
  const cellActions = createCellActions(context);
  return {
    ...createPhotoActions(context, cellActions.selectCell),
    ...cellActions,
    ...createTransformActions(context),
    ...sheetActions,
    ...createProjectActions(context),
  };
}

function commit(
  { store }: ActionContext,
  change: Parameters<EditorStore['changeProject']>[0],
): void {
  store.changeProject(change);
  store.commitChange();
}

function getCell({ store }: ActionContext, cellIndex: number) {
  return getCurrentSheet(store.getState().project).cells[cellIndex];
}

/** Animates the Photo of a Cell from `from` to what it is now. An empty Cell has nothing to move. */
function animatePhoto(
  context: ActionContext,
  cellIndex: number,
  from: Cell,
  durationMs: number,
): void {
  const sheet = getCurrentSheet(context.store.getState().project);
  if (!sheet.cells[cellIndex]?.photoId) return;
  context.animations.changePhotoTransform(
    sheet.id,
    cellIndex,
    getPhotoTransform(from),
    durationMs,
  );
  context.requestDraw();
}

/** Where the Cells of the Current Sheet are now, to move them from there. */
function getRectsSheetWidthFraction(
  context: ActionContext,
): RectSheetWidthFraction[] {
  const geometry = context.getPreviewGeometry();
  const sheetWidthCanvasPx = geometry.canvasSize.width;
  const { project } = context.store.getState();
  return changes
    .getCurrentCellRects(project, geometry)
    .map(({ x, y, width, height }) => ({
      x: x / sheetWidthCanvasPx,
      y: y / sheetWidthCanvasPx,
      width: width / sheetWidthCanvasPx,
      height: height / sheetWidthCanvasPx,
    }));
}

function reportPlacing(
  context: ActionContext,
  unplacedPhotoCount: number,
  addedSheetCount: number,
): void {
  if (unplacedPhotoCount) {
    const rest = unplacedPhotoCount > 1 ? 'photos are' : 'photo is';
    context.showToast(
      `Reached ${MAX_SHEET_COUNT} sheets. ${unplacedPhotoCount} ${rest} in Photos only.`,
    );
  } else if (addedSheetCount) {
    const noun = addedSheetCount > 1 ? 'sheets' : 'sheet';
    context.showToast(`Added ${addedSheetCount} new ${noun}.`);
  }
}

/** Takes the Cells and shows the message. The caller starts the fades. */
function place(
  context: ActionContext,
  photoIds: readonly PhotoId[],
  target: { cellIndex: number; isReplacing: boolean },
): readonly PlacedPhoto[] {
  // Once only: placePhotos() makes the ids of new Sheets at random.
  const result = placePhotos(context.store.getState().project, photoIds, {
    firstCellIndex: target.cellIndex,
    isReplacingFirstCell: target.isReplacing,
  });
  context.store.changeProject(() => result.project);
  reportPlacing(context, result.unplacedPhotoCount, result.addedSheetCount);
  return result.placedPhotos;
}

/** Both counters go back to 0 when all Photos of all running calls are done. */
function countPhotos(
  { store }: ActionContext,
  addedToLoad: number,
  addedLoaded: number,
): void {
  const state = store.getState();
  const toLoad = state.photosToLoadCount + addedToLoad;
  const loaded = state.photosLoadedCount + addedLoaded;
  const isDone = loaded >= toLoad;
  store.changeUi({
    photosToLoadCount: isDone ? 0 : toLoad,
    photosLoadedCount: isDone ? 0 : loaded,
  });
}

async function loadFile(
  context: ActionContext,
  photoId: PhotoId,
  file: File,
): Promise<void> {
  try {
    const photo = await context.photoLibrary.loadPhotoFile(photoId, file);
    context.savePhoto(photo);
    context.animations.markPhotoReady(photoId);
  } catch {
    context.store.changeProject((project) =>
      changes.discardPhoto(project, photoId),
    );
    context.showToast(`Couldn't open ${file.name}.`);
  }
}

async function addFiles(
  context: ActionContext,
  files: readonly File[],
  target: { cellIndex: number; isReplacing: boolean },
): Promise<void> {
  // A file with no type is tried too.
  const images = files.filter(
    (file) => !file.type || file.type.startsWith('image/'),
  );
  if (!images.length) return;
  const photoIds = images.map((file) =>
    context.photoLibrary.reservePhoto(file.name),
  );
  // The Cells are taken before any file is decoded.
  for (const placed of place(context, photoIds, target))
    context.animations.fadeInCellWhenPhotoReady(
      placed.sheetId,
      placed.cellIndex,
      placed.photoId,
      220,
    );
  countPhotos(context, images.length, 0);
  context.requestDraw();
  // One after the other, with a pause, so the counter moves and the user can tap.
  for (const [index, file] of images.entries()) {
    await loadFile(context, photoIds[index], file);
    countPhotos(context, 0, 1);
    context.requestDraw();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  context.store.commitChange();
}

async function addSamples(context: ActionContext): Promise<void> {
  const samples = await context.photoLibrary.createSamplePhotos();
  samples.forEach(context.savePhoto);
  context.store.changeProject(changes.clearSheet);
  const photoIds = samples.map((sample) => sample.id);
  for (const placed of place(context, photoIds, {
    cellIndex: 0,
    isReplacing: false,
  }))
    context.animations.fadeInCell(placed.sheetId, placed.cellIndex, 220);
  context.store.commitChange();
  context.requestDraw();
}

function placeFromLibrary(context: ActionContext, photoId: PhotoId): void {
  const state = context.store.getState();
  const cellIndex =
    state.selectedCellIndex ??
    changes.findEmptyCellIndex(getCurrentSheet(state.project));
  if (cellIndex === null) {
    context.showToast('Select a cell first.');
    return;
  }
  context.store.changeProject((project) =>
    changes.putPhotoInCell(project, cellIndex, photoId),
  );
  const sheet = getCurrentSheet(context.store.getState().project);
  context.animations.fadeInCell(sheet.id, cellIndex, 220);
  context.store.commitChange();
  context.requestDraw();
}

function createPhotoActions(
  context: ActionContext,
  selectCell: EditorActions['selectCell'],
) {
  return {
    addPhotos: (files, target) => addFiles(context, files, target),
    addSamplePhotos: () => addSamples(context),
    placeLibraryPhoto: (photoId) => placeFromLibrary(context, photoId),
    removePhoto(cellIndex) {
      commit(context, (project) => changes.removePhoto(project, cellIndex));
      selectCell(null);
    },
  } satisfies Partial<EditorActions>;
}

function select(context: ActionContext, cellIndex: number | null): void {
  const { store, photoLibrary } = context;
  const state = store.getState();
  const isEditingPhoto = Boolean(
    getReadyPhotoCell(state.project, cellIndex, photoLibrary.previewSource),
  );
  let mode = leavePhotoEditing(state);
  if (isEditingPhoto)
    mode = state.isEditingPhoto
      ? {}
      : { isEditingPhoto: true, activeTab: 'layout', photoTool: 'zoom' };
  store.changeUi({
    ...mode,
    selectedCellIndex: cellIndex,
    selectedAtMs: performance.now(),
    isSwapMode: false,
    // The tools must be visible after a tap on a Cell.
    ...(cellIndex === null ? {} : { isToolbarCollapsed: false }),
  });
  if (isEditingPhoto && claimDragHint())
    context.showToast('Drag to move. Pinch to zoom.');
}

/** A Swap: the two Cells change places, with their Photo Transforms. */
function swap(
  context: ActionContext,
  firstCellIndex: number,
  secondCellIndex: number,
): void {
  const rects = getRectsSheetWidthFraction(context);
  const sheetId = getCurrentSheet(context.store.getState().project).id;
  context.store.changeProject((project) =>
    changes.swapCells(project, firstCellIndex, secondCellIndex),
  );
  if (rects[firstCellIndex] && rects[secondCellIndex]) {
    context.animations.moveCell(
      sheetId,
      firstCellIndex,
      rects[secondCellIndex],
      240,
    );
    context.animations.moveCell(
      sheetId,
      secondCellIndex,
      rects[firstCellIndex],
      240,
    );
  }
  context.store.commitChange();
  const hasPhoto = Boolean(getCell(context, secondCellIndex)?.photoId);
  select(context, hasPhoto ? secondCellIndex : null);
}

/** Each Photo that stays moves from its old Cell to its new one. */
function changeLayout(context: ActionContext, layoutId: LayoutId): void {
  const { store } = context;
  const oldRects = getRectsSheetWidthFraction(context);
  const filledRects = getCurrentSheet(store.getState().project).cells.flatMap(
    (cell, cellIndex) => (cell.photoId ? [oldRects[cellIndex]] : []),
  );
  store.changeProject((project) => changes.changeLayout(project, layoutId));
  const sheet = getCurrentSheet(store.getState().project);
  sheet.cells.forEach((cell, cellIndex) => {
    const fromRect = filledRects[cellIndex];
    if (cell.photoId && fromRect)
      context.animations.moveCell(sheet.id, cellIndex, fromRect, 260);
  });
  const { selectedCellIndex } = store.getState();
  if (selectedCellIndex !== null && selectedCellIndex >= sheet.cells.length)
    store.changeUi({ selectedCellIndex: null });
  store.commitChange();
  context.requestDraw();
}

function createCellActions(context: ActionContext) {
  return {
    selectCell: (cellIndex) => select(context, cellIndex),
    swapCells: (first, second) => swap(context, first, second),
    setLayout: (layoutId) => changeLayout(context, layoutId),
  } satisfies Partial<EditorActions>;
}

const FIT_MODE_NAMES: Record<FitMode, string> = { fill: 'Fill', fit: 'Fit' };

function setFitModeOfCell(
  context: ActionContext,
  cellIndex: number,
  fitMode: FitMode,
): void {
  const from = getCell(context, cellIndex);
  if (!from || from.fitMode === fitMode) return;
  context.store.changeProject((project) =>
    changes.setFitMode(project, cellIndex, fitMode),
  );
  animatePhoto(context, cellIndex, from, 220);
  context.store.commitChange();
}

function setFitModeEverywhere(context: ActionContext, fitMode: FitMode): void {
  const { project } = context.store.getState();
  const changedCells = project.sheets.flatMap((sheet) =>
    sheet.cells.filter((cell) => cell.fitMode !== fitMode),
  );
  const name = FIT_MODE_NAMES[fitMode];
  const wasDefault = project.sheetStyle.defaultFitMode === fitMode;
  if (!changedCells.length && wasDefault) {
    context.showToast(`All photos already use ${name}`);
    return;
  }
  const oldCells = getCurrentSheet(project).cells;
  context.store.changeProject((current) =>
    changes.setFitModeForAllCells(current, fitMode),
  );
  // Only the Current Sheet is on the screen.
  oldCells.forEach((cell, cellIndex) => {
    if (cell.fitMode !== fitMode) animatePhoto(context, cellIndex, cell, 220);
  });
  context.store.commitChange();
  const count = changedCells.filter((cell) => cell.photoId).length;
  if (!count) context.showToast(`New photos will use ${name}`);
  else
    context.showToast(
      `${count} ${count > 1 ? 'photos' : 'photo'} set to ${name}`,
      { label: 'Undo', run: () => undoOrRedo(context, 'undo') },
    );
}

function setZoomOfSelectedCell(
  context: ActionContext,
  zoomRatio: number,
): void {
  const { store, photoLibrary } = context;
  const { project, selectedCellIndex } = store.getState();
  const photos = photoLibrary.previewSource;
  if (
    selectedCellIndex === null ||
    !getReadyPhotoCell(project, selectedCellIndex, photos)
  )
    return;
  store.changeProject((current) =>
    changes.zoomPhoto(
      current,
      selectedCellIndex,
      snapZoom(zoomRatio),
      photos,
      context.getPreviewGeometry(),
    ),
  );
  context.requestDraw();
}

function alignSelectedPhoto(context: ActionContext, target: AlignTarget): void {
  const { project, selectedCellIndex } = context.store.getState();
  if (selectedCellIndex === null) return;
  const aligned = changes.alignPhoto(
    project,
    selectedCellIndex,
    target,
    context.photoLibrary.previewSource,
    context.getPreviewGeometry(),
  );
  if (!aligned) return;
  context.store.changeProject(() => aligned.project);
  animatePhoto(context, selectedCellIndex, aligned.from, 220);
  context.store.commitChange();
}

/** Center, Rotate, and Flip: change the Selected Cell, animate, and commit. */
function changeSelectedPhoto(
  context: ActionContext,
  change: typeof changes.centerPhoto,
  durationMs: number,
): void {
  const { selectedCellIndex } = context.store.getState();
  if (selectedCellIndex === null) return;
  const from = getCell(context, selectedCellIndex);
  if (!from) return;
  context.store.changeProject((project) => change(project, selectedCellIndex));
  animatePhoto(context, selectedCellIndex, from, durationMs);
  context.store.commitChange();
}

function createTransformActions(context: ActionContext) {
  return {
    setFitMode: (cellIndex, fitMode) =>
      setFitModeOfCell(context, cellIndex, fitMode),
    setFitModeForAllCells: (fitMode) => setFitModeEverywhere(context, fitMode),
    setZoom: (zoomRatio) => setZoomOfSelectedCell(context, zoomRatio),
    alignPhoto: (target) => alignSelectedPhoto(context, target),
    centerPhoto: () => changeSelectedPhoto(context, changes.centerPhoto, 220),
    rotatePhoto: () => changeSelectedPhoto(context, changes.rotatePhoto, 260),
    flipPhoto: (direction) =>
      changeSelectedPhoto(
        context,
        (project, cellIndex) =>
          changes.flipPhoto(project, cellIndex, direction),
        240,
      ),
  } satisfies Partial<EditorActions>;
}

function goToSheet(context: ActionContext, sheetIndex: number): void {
  const { store } = context;
  const state = store.getState();
  const oldIndex = state.project.currentSheetIndex;
  if (sheetIndex === oldIndex || !state.project.sheets[sheetIndex]) return;
  store.changeProject((project) => ({
    ...project,
    currentSheetIndex: sheetIndex,
  }));
  store.changeUi({
    selectedCellIndex: null,
    isSwapMode: false,
    ...leavePhotoEditing(state),
  });
  if (!isMotionReduced())
    context.playSheetSlide(sheetIndex > oldIndex ? 'toNext' : 'toPrevious');
  context.scheduleSave();
}

/** Committed first and shown after, so Redo stays on the Sheet before the new one. */
function addSheetAfterCurrent(
  context: ActionContext,
  isDuplicate: boolean,
): void {
  const { project } = context.store.getState();
  if (project.sheets.length >= MAX_SHEET_COUNT) {
    context.showToast(`A project can have up to ${MAX_SHEET_COUNT} sheets.`);
    return;
  }
  const current = getCurrentSheet(project);
  const sheet = isDuplicate
    ? changes.createDuplicateSheet(current)
    : createSheet(current.layoutId, project.sheetStyle.defaultFitMode);
  commit(context, (old) => changes.insertSheet(old, sheet));
  goToSheet(context, project.currentSheetIndex + 1);
}

function clearCurrentSheet(context: ActionContext): void {
  const { store } = context;
  const state = store.getState();
  const sheet = getCurrentSheet(state.project);
  if (!hasPhotos(sheet)) return;
  context.startCrossfade(220);
  store.changeProject(changes.clearSheet);
  store.changeUi({
    selectedCellIndex: null,
    isSwapMode: false,
    ...leavePhotoEditing(state),
  });
  store.commitChange();
  context.showToast('Sheet cleared', {
    label: 'Undo',
    run: () => restoreSheet(context, sheet),
  });
}

/** The Undo in the Toast of "Clear sheet". It also works from another Sheet. */
function restoreSheet(
  context: ActionContext,
  cleared: ReturnType<typeof getCurrentSheet>,
): void {
  const restored = changes.restoreClearedCells(
    context.store.getState().project,
    cleared.id,
    cleared.cells,
  );
  if (!restored) return;
  context.store.changeProject(() => restored);
  cleared.cells.forEach((cell, cellIndex) => {
    if (cell.photoId) context.animations.fadeInCell(cleared.id, cellIndex, 220);
  });
  context.store.commitChange();
  context.requestDraw();
}

function createSheetActions(context: ActionContext) {
  return {
    goToSheet: (sheetIndex) => goToSheet(context, sheetIndex),
    addSheet: () => addSheetAfterCurrent(context, false),
    duplicateSheet: () => addSheetAfterCurrent(context, true),
    moveSheet: (direction) =>
      commit(context, (project) => changes.moveSheet(project, direction)),
    deleteSheet() {
      context.store.changeProject(changes.deleteSheet);
      // Photo Editing stays on, with no Selected Cell. An old behavior that we keep.
      context.store.changeUi({ selectedCellIndex: null });
      context.store.commitChange();
    },
    clearSheet: () => clearCurrentSheet(context),
  } satisfies Partial<EditorActions>;
}

// The order of change, resize, and commit differs between the next three actions. A resize
// draws and clamps at once, so the order decides which Offset the History Step holds.
function changePaper(
  context: ActionContext,
  paper: { paperSizeId?: PaperSizeId; isLandscape?: boolean },
): void {
  context.store.changeProject((project) => changes.setPaper(project, paper));
  context.resizeStage('paperChange');
  context.store.commitChange();
}

function useTemplate(context: ActionContext, template: Template): void {
  context.startCrossfade(200);
  context.store.changeProject((project) =>
    applyTemplateToProject(project, template),
  );
  context.store.changeUi({ selectedCellIndex: null });
  context.store.commitChange();
  context.resizeStage('none');
  context.showToast(`Using ${template.name}`);
}

function undoOrRedo(context: ActionContext, direction: 'undo' | 'redo'): void {
  const state = context.store.getState();
  if (!(direction === 'undo' ? state.canUndo : state.canRedo)) return;
  context.startCrossfade(150);
  context.store[direction]();
  context.resizeStage('none');
}

function saveTemplate(
  context: ActionContext,
  name: string,
  templateId?: TemplateId,
): boolean {
  const { project } = context.store.getState();
  return context.templateLibrary.saveTemplate(
    createTemplate(name, project, templateId),
  );
}

async function startNewProject(context: ActionContext): Promise<void> {
  const { store } = context;
  await context.clearStorage();
  context.photoLibrary.clear();
  context.animations.clear();
  store.changeUi({
    selectedCellIndex: null,
    isEditingPhoto: false,
    activeTab: 'layout',
  });
  store.openProject(createProject());
  context.resizeStage('none');
  context.showToast('New project');
}

function createProjectActions(context: ActionContext) {
  return {
    setPaper: (paper) => changePaper(context, paper),
    applyTemplate: (template) => useTemplate(context, template),
    saveTemplateFromSheet: (name, templateId) =>
      saveTemplate(context, name, templateId),
    setIsShowingOriginal(isShowing) {
      if (context.store.getState().isShowingOriginal === isShowing) return;
      context.startCrossfade(120);
      context.store.changeUi({ isShowingOriginal: isShowing });
    },
    startNewProject: () => startNewProject(context),
    undo: () => undoOrRedo(context, 'undo'),
    redo: () => undoOrRedo(context, 'redo'),
  } satisfies Partial<EditorActions>;
}
