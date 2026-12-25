import { createProject, getCurrentSheet } from '../domain/project.ts';
import type {
  EdgeAllowance,
  Photo,
  Sheet,
  SizeCanvasPx,
} from '../domain/types.ts';
import { createCellAnimations } from '../drawing/cellAnimations.ts';
import {
  createSheetPreview,
  type GestureOverlay,
  type SheetPreview,
} from '../drawing/sheetPreview.ts';
import type { ExportSettings } from '../export/exportSheet.ts';
import {
  createPhotoLibrary,
  type PhotoLibrary,
} from '../photos/photoLibrary.ts';
import { createAutosave } from '../storage/autosave.ts';
import {
  openProjectStorage,
  type ProjectStorage,
} from '../storage/projectStorage.ts';
import {
  loadEdgeAllowance,
  loadIsToolbarCollapsed,
  saveEdgeAllowance,
  saveIsToolbarCollapsed,
} from '../storage/settings.ts';
import {
  createTemplateLibrary,
  type TemplateLibrary,
} from '../templates/templateLibrary.ts';
import { attachCanvasGestures, type CanvasGestures } from './canvasGestures.ts';
import { createEditorActions, type EditorActions } from './editorActions.ts';
import { createEditorStore, type EditorStore } from './editorStore.ts';
import { createExportedFiles } from './exportedFiles.ts';
import { attachKeyboardShortcuts } from './keyboardShortcuts.ts';
import { emptyCellsWithoutPhoto } from './projectChanges.ts';

export interface ToastAction {
  label: string;
  run: () => void;
}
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
  /** Guides on the screen now. For the test hook. */
  getSnapGuideCount(): number;
  /** Asks for a new draw of the Preview. */
  requestDraw(): void;
  startCrossfade(durationMs: number): void;
  /** Exports the Sheet, or gives the file from before when nothing changed. */
  getExportedFile(sheet: Sheet, settings: ExportSettings): Promise<Blob>;
}
// Long enough after the start that the screen has settled before the message shows.
const PREVIEW_ONLY_TOAST_DELAY_MS = 800;
const NO_OVERLAY: GestureOverlay = {
  stretch: null,
  snapGuides: [],
  snapGuidesShownAtMs: 0,
};

interface EditorOptions {
  showToast: (message: string, action?: ToastAction) => void;
  /** Closes the menu, or the Image Viewer, or the top Dialog. False when nothing was open. */
  closeTopLayer: () => boolean;
  /** Only a Dialog counts. A menu and the Image Viewer do not. */
  hasOpenDialog: () => boolean;
}

interface AttachedStage {
  parts: StageParts;
  preview: SheetPreview;
  gestures: CanvasGestures | null;
}

/** The parts that live as long as the Editor, with or without a Stage. */
function createParts(options: EditorOptions) {
  const storage = openProjectStorage();
  const stage = createStageSlot();
  const saving = createSaving(storage, options.showToast, () => store);
  const store = createEditorStore({
    initialProject: createProject(),
    onSaveNeeded: saving.schedule,
  });
  watchToolbar(store);
  store.subscribe(stage.requestDraw);
  const photoLibrary = createPhotoLibrary({
    onPhotosChanged() {
      const revision = store.getState().photoLibraryRevision + 1;
      store.changeUi({ photoLibraryRevision: revision });
    },
    onPreviewBitmapReady: stage.requestDraw,
  });
  return {
    storage,
    stage,
    saving,
    store,
    photoLibrary,
    templateLibrary: createTemplateLibrary(),
    animations: createCellAnimations(),
    edgeAllowance: createEdgeAllowanceValue(),
  };
}
type EditorParts = ReturnType<typeof createParts>;

/** Holds the attached Stage. Without one, drawing and sizing do nothing. */
function createStageSlot() {
  let attached: AttachedStage | null = null;
  return {
    get: () => attached,
    set(stage: AttachedStage) {
      attached = stage;
    },
    remove(stage: AttachedStage) {
      if (attached === stage) attached = null;
    },
    requestDraw: () => attached?.preview.requestDraw(),
    startCrossfade: (durationMs: number) =>
      attached?.preview.startCrossfade(durationMs),
    resize: (motion: 'none' | 'paperChange') =>
      attached?.preview.setCanvasSize(
        attached.parts.resizeSheetToStage(motion),
      ),
    getCanvasSize: (): SizeCanvasPx =>
      attached?.preview.getCanvasSize() ?? { width: 0, height: 0 },
  };
}

// Read once and kept, because the Preview needs it in each frame.
function createEdgeAllowanceValue() {
  let edgeAllowance = loadEdgeAllowance();
  return {
    get: () => edgeAllowance,
    /** False when the browser refuses to save it. */
    set(newEdgeAllowance: EdgeAllowance) {
      if (!saveEdgeAllowance(newEdgeAllowance)) return false;
      edgeAllowance = newEdgeAllowance;
      return true;
    },
  };
}

function createActions(
  parts: EditorParts,
  { showToast }: EditorOptions,
): EditorActions {
  const { storage, stage, saving, store } = parts;
  return createEditorActions({
    store,
    photoLibrary: parts.photoLibrary,
    templateLibrary: parts.templateLibrary,
    animations: parts.animations,
    getPreviewGeometry: () => ({
      canvasSize: stage.getCanvasSize(),
      edgeAllowance: parts.edgeAllowance.get(),
    }),
    requestDraw: stage.requestDraw,
    startCrossfade: stage.startCrossfade,
    resizeStage: stage.resize,
    playSheetSlide: (direction) => stage.get()?.parts.playSheetSlide(direction),
    showToast,
    savePhoto: (photo: Photo) =>
      void storage.then((opened) => opened.savePhoto(photo)),
    clearStorage: saving.clear,
    scheduleSave: saving.schedule,
  });
}

function getScene(parts: EditorParts, attached: AttachedStage) {
  const state = parts.store.getState();
  const { project } = state;
  return {
    sheet: getCurrentSheet(project),
    sheetStyle: project.sheetStyle,
    adjustments: project.adjustments,
    edgeAllowance: parts.edgeAllowance.get(),
    photos: parts.photoLibrary.previewSource,
    selectedCellIndex: state.selectedCellIndex,
    selectedAtMs: state.selectedAtMs,
    isSwapMode: state.isSwapMode,
    isShowingOriginal: state.isShowingOriginal,
    gestureOverlay: attached.gestures?.getOverlay() ?? NO_OVERLAY,
  };
}

/** Starts everything that needs the Stage. The returned function stops all of it. */
function attachStage(
  parts: EditorParts,
  actions: EditorActions,
  options: EditorOptions,
  stageParts: StageParts,
): () => void {
  const { stage, store, animations } = parts;
  const photos = parts.photoLibrary.previewSource;
  const attached: AttachedStage = {
    parts: stageParts,
    preview: createSheetPreview({
      canvas: stageParts.canvas,
      animations,
      getScene: () => getScene(parts, attached),
      onSheetClamped: (drawn: Sheet, clamped: Sheet) =>
        store.applyClampedSheet(drawn, clamped),
    }),
    gestures: null,
  };
  attached.gestures = attachCanvasGestures({
    canvas: stageParts.canvas,
    store,
    actions,
    photos,
    getEdgeAllowance: parts.edgeAllowance.get,
    animations,
    requestDraw: stage.requestDraw,
    onEmptyCellTap: stageParts.onEmptyCellTap,
    showToast: options.showToast,
  });
  const detachKeys = attachKeyboardShortcuts({
    store,
    actions,
    photos,
    closeTopLayer: options.closeTopLayer,
    hasOpenDialog: options.hasOpenDialog,
  });
  stage.set(attached);
  stage.resize('none');
  // Kept from the old app, which drew again when its fonts were ready.
  void document.fonts?.ready.then(stage.requestDraw);
  return () => {
    attached.preview.destroy();
    attached.gestures?.destroy();
    detachKeys();
    stage.remove(attached);
  };
}

/** Returns at once with an empty Project. The saved one shows when it is loaded. */
export function createEditor(options: EditorOptions): Editor {
  const parts = createParts(options);
  const { stage, store, photoLibrary, edgeAllowance } = parts;
  const actions = createActions(parts, options);
  const exportedFiles = createExportedFiles({
    getProject: () => store.getState().project,
    getEdgeAllowance: edgeAllowance.get,
    openFullSizeSource: (photoIds) => photoLibrary.openFullSizeSource(photoIds),
    onSheetClamped: (drawn, clamped) => store.applyClampedSheet(drawn, clamped),
  });
  void loadSavedWork({
    storage: parts.storage,
    store,
    photoLibrary,
    showToast: options.showToast,
    allowSaving: parts.saving.allow,
    resize: () => stage.resize('none'),
  });

  return {
    store,
    actions,
    photoLibrary,
    templateLibrary: parts.templateLibrary,
    getEdgeAllowance: edgeAllowance.get,
    setEdgeAllowance(newEdgeAllowance) {
      if (!edgeAllowance.set(newEdgeAllowance)) return false;
      exportedFiles.clear();
      stage.requestDraw();
      return true;
    },
    attachStage: (stageParts) =>
      attachStage(parts, actions, options, stageParts),
    resizeStage: () => stage.resize('none'),
    getCanvasSize: stage.getCanvasSize,
    getSnapGuideCount: () =>
      stage.get()?.gestures?.getOverlay().snapGuides.length ?? 0,
    requestDraw: stage.requestDraw,
    startCrossfade: stage.startCrossfade,
    getExportedFile: (sheet: Sheet, settings: ExportSettings) =>
      exportedFiles.getFile(sheet, settings),
  };
}

/**
 * The Autosave, behind a lock. It stays closed until the saved work was read. So a Project
 * that could not be read is never written over.
 */
function createSaving(
  storage: Promise<ProjectStorage>,
  showToast: EditorOptions['showToast'],
  getStore: () => EditorStore,
) {
  let isAllowed = false;
  let isWaiting = false;
  const autosave = createAutosave({
    getProject: () => getStore().getState().project,
    saveProject: async (project) => (await storage).saveProject(project),
    onFirstFailure: () => showToast("Couldn't save your work in this browser."),
  });

  const allow = () => {
    isAllowed = true;
    if (isWaiting) autosave.schedule();
    isWaiting = false;
  };

  return {
    schedule: () => {
      if (isAllowed) autosave.schedule();
      else isWaiting = true;
    },
    allow,
    /** For "New project": the user gives up the saved work, so writing is safe again. */
    clear: async () => {
      await (await storage).clear();
      allow();
    },
  };
}

function watchToolbar(store: EditorStore): void {
  let isCollapsed = loadIsToolbarCollapsed();
  store.changeUi({ isToolbarCollapsed: isCollapsed });
  store.subscribe(() => {
    if (store.getState().isToolbarCollapsed === isCollapsed) return;
    isCollapsed = !isCollapsed;
    saveIsToolbarCollapsed(isCollapsed);
  });
}

interface Loading {
  storage: Promise<ProjectStorage>;
  store: EditorStore;
  photoLibrary: PhotoLibrary;
  showToast: EditorOptions['showToast'];
  allowSaving: () => void;
  resize: () => void;
}

/** Brings the saved Project and its Photos onto the screen, and makes the first History Step. */
async function loadSavedWork(loading: Loading): Promise<void> {
  const { store } = loading;
  try {
    const storage = await loading.storage;
    const saved = await storage.loadProject();
    const photos = saved ? await storage.loadPhotos() : [];
    if (saved) {
      loading.photoLibrary.restorePhotos(photos);
      reportPreviewOnlyPhotos(loading, photos);
      const project = emptyCellsWithoutPhoto(
        saved,
        loading.photoLibrary.previewSource,
      );
      store.changeProject(() => project);
    }
    // Last, so that no failure above can lead to a write.
    loading.allowSaving();
  } catch {
    // A read error. The app works, but it saves nothing over what it could not read.
    // The user must know that, or a whole session of work is lost in silence.
    loading.showToast(
      "Couldn't open your saved work. Changes now aren't saved.",
      { label: 'Reload', run: () => location.reload() },
    );
  }
  // The order is part of the behavior: change, commit, resize.
  store.commitChange();
  loading.resize();
}

function reportPreviewOnlyPhotos(
  { showToast }: Loading,
  photos: readonly Photo[],
): void {
  const count = photos.filter((photo) => photo.file === null).length;
  if (!count) return;
  const [were, them] =
    count > 1 ? ['photos were', 'them'] : ['photo was', 'it'];
  setTimeout(
    () =>
      showToast(
        `${count} ${were} only saved as a preview in this browser. Replace ${them} for full quality.`,
      ),
    PREVIEW_ONLY_TOAST_DELAY_MS,
  );
}
