import { getCurrentSheet } from '../domain/project.ts';
import type {
  AdjustmentId,
  Cell,
  PhotoSource,
  Project,
  Sheet,
  SizePhotoPx,
} from '../domain/types.ts';

export type TabId = 'layout' | 'frame' | 'adjust' | 'photos';
export type FrameToolId = 'margin' | 'spacing' | 'cornerRadius' | 'background';
export type PhotoToolId = 'zoom' | 'fit' | 'center' | 'align';
export type MarginSidesId =
  'all' | 'topAndBottom' | 'leftAndRight' | 'top' | 'bottom' | 'left' | 'right';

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
}): EditorStore {
  const holder = createStateHolder(createInitialState(options.initialProject));
  const { setState } = holder;
  let history: History = { steps: [], stepIndex: -1 };

  /** For each change of the History Steps: a new step, a step shown again, or a new Project. */
  function showHistoryStep(next: History, changes: Partial<EditorState>) {
    history = next;
    setState({
      ...changes,
      commitCount: holder.getState().commitCount + 1,
      canUndo: history.stepIndex > 0,
      canRedo: history.stepIndex < history.steps.length - 1,
    });
    options.onSaveNeeded();
  }

  function moveInHistory(stepCount: 1 | -1): void {
    const stepIndex = history.stepIndex + stepCount;
    const project = history.steps[stepIndex];
    if (!project) return;
    showHistoryStep(
      { steps: history.steps, stepIndex },
      { project, ...leaveEmptiedCell(holder.getState(), project) },
    );
  }

  return {
    getState: holder.getState,
    subscribe: holder.subscribe,
    changeProject(change) {
      const oldProject = holder.getState().project;
      const project = change(oldProject);
      if (project !== oldProject) setState({ project });
    },
    changeUi(changes) {
      if (hasNewValue(holder.getState(), changes)) setState(changes);
    },
    commitChange() {
      const next = addHistoryStep(history, holder.getState().project);
      if (next !== history) showHistoryStep(next, {});
    },
    undo: () => moveInHistory(-1),
    redo: () => moveInHistory(1),
    openProject(project) {
      showHistoryStep({ steps: [project], stepIndex: 0 }, { project });
    },
    applyClampedSheet(drawnSheet, clampedSheet) {
      const oldProject = holder.getState().project;
      const project = replaceSheet(oldProject, drawnSheet, clampedSheet);
      if (project !== oldProject) setState({ project });
    },
  };
}

/** The state object and its listeners. */
function createStateHolder(initialState: EditorState) {
  let state = initialState;
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setState: (changes: Partial<EditorState>) => {
      state = { ...state, ...changes };
      listeners.forEach((listener) => listener());
    },
  };
}

// By object, not by id: a newer Sheet with the same id must stay as it is.
function replaceSheet(
  project: Project,
  drawnSheet: Sheet,
  clampedSheet: Sheet,
): Project {
  const sheetIndex = project.sheets.indexOf(drawnSheet);
  if (drawnSheet === clampedSheet || sheetIndex < 0) return project;
  const sheets = project.sheets.with(sheetIndex, clampedSheet);
  return { ...project, sheets };
}

function hasNewValue(
  state: EditorState,
  changes: Partial<EditorUiState>,
): boolean {
  return Object.entries(changes).some(
    ([name, value]) => state[name as keyof EditorUiState] !== value,
  );
}

interface History {
  /** Projects are never changed in place, so a step is the Project object itself. */
  steps: readonly Project[];
  stepIndex: number;
}

const MAX_HISTORY_STEP_COUNT = 80;

/** Returns the same History when the Project has the content of the current step. */
function addHistoryStep(history: History, project: Project): History {
  const currentStep = history.steps[history.stepIndex];
  if (currentStep && hasEqualContent(currentStep, project)) return history;
  const steps = [
    ...history.steps.slice(0, history.stepIndex + 1),
    withoutNegativeZeros(project),
  ].slice(-MAX_HISTORY_STEP_COUNT);
  return { steps, stepIndex: steps.length - 1 };
}

// "Align" can give an Offset of -0. The old history was JSON text, which turns it into 0, so a
// step that Undo brings back must hold 0 too. The Project on the screen keeps its -0, as before.
function withoutNegativeZeros(project: Project): Project {
  const isNegativeZero = (cell: Cell) =>
    Object.is(cell.offsetXCellFraction, -0) ||
    Object.is(cell.offsetYCellFraction, -0);
  if (!project.sheets.some((sheet) => sheet.cells.some(isNegativeZero)))
    return project;
  const sheets = project.sheets.map((sheet) => ({
    ...sheet,
    cells: sheet.cells.map((cell) => ({
      ...cell,
      offsetXCellFraction: cell.offsetXCellFraction || 0,
      offsetYCellFraction: cell.offsetYCellFraction || 0,
    })),
  }));
  return { ...project, sheets };
}

/** Compares values, not objects. The order of the keys does not count, and -0 equals 0. */
export function hasEqualContent(first: unknown, second: unknown): boolean {
  if (Object.is(first, second) || first === second) return true;
  if (
    typeof first !== 'object' ||
    typeof second !== 'object' ||
    first === null ||
    second === null
  )
    return false;
  const firstEntries = Object.entries(first);
  return (
    firstEntries.length === Object.keys(second).length &&
    firstEntries.every(([name, value]) =>
      hasEqualContent(value, (second as Record<string, unknown>)[name]),
    )
  );
}

// Undo and Redo can bring back a Project where the Selected Cell has no Photo. Then
// Photo Editing ends. This is also so when no Cell is selected, after "Delete sheet".
function leaveEmptiedCell(
  state: EditorState,
  project: Project,
): Partial<EditorUiState> {
  const { selectedCellIndex } = state;
  const cell =
    selectedCellIndex === null
      ? undefined
      : getCurrentSheet(project).cells[selectedCellIndex];
  if (cell && cell.photoId !== null) return {};
  return { selectedCellIndex: null, ...leavePhotoEditing(state) };
}

/** Photo Editing always leads back to the Layout Tab, not to the Tab from before. */
export function leavePhotoEditing(
  state: EditorUiState,
): Partial<EditorUiState> {
  return state.isEditingPhoto
    ? { isEditingPhoto: false, activeTab: 'layout' }
    : {};
}

/** The Cell and its Photo size, only when the Photo is loaded. Editing a Photo needs both. */
export function getReadyPhotoCell(
  project: Project,
  cellIndex: number | null,
  photos: PhotoSource,
): { cell: Cell; sizePhotoPx: SizePhotoPx } | null {
  if (cellIndex === null) return null;
  const cell = getCurrentSheet(project).cells[cellIndex];
  if (!cell || cell.photoId === null) return null;
  const photo = photos.getPhoto(cell.photoId);
  if (photo?.status !== 'ready' || !photo.sizePhotoPx) return null;
  return { cell, sizePhotoPx: photo.sizePhotoPx };
}

function createInitialState(project: Project): EditorState {
  return {
    project,
    activeTab: 'layout',
    frameTool: 'margin',
    marginSides: 'all',
    adjustmentTool: 'contrast',
    photoTool: 'zoom',
    selectedCellIndex: null,
    selectedAtMs: 0,
    isEditingPhoto: false,
    isSwapMode: false,
    isShowingOriginal: false,
    isToolbarCollapsed: false,
    photosToLoadCount: 0,
    photosLoadedCount: 0,
    photoLibraryRevision: 0,
    commitCount: 0,
    canUndo: false,
    canRedo: false,
  };
}
