// Shared by both options: the EditorStore interface and the pure state changes.

export interface Cell {
  photoId: string | null;
  offsetXCellFraction: number;
  offsetYCellFraction: number;
  zoomRatio: number;
}
export interface Sheet {
  id: string;
  cells: readonly Cell[];
}
export interface Project {
  sheets: readonly Sheet[];
  currentSheetIndex: number;
  marginPercent: number;
  spacingPercent: number;
  backgroundColor: string;
}
export interface EditorUiState {
  selectedCellIndex: number | null;
  selectedAtMs: number;
  isEditingPhoto: boolean;
  photoLibraryRevision: number;
}
export interface EditorState extends EditorUiState {
  project: Project;
  commitCount: number;
  canUndo: boolean;
  canRedo: boolean;
}
export interface EditorStore {
  getState(): EditorState;
  subscribe(listener: () => void): () => void;
  changeProject(change: (project: Project) => Project): void;
  changeUi(changes: Partial<EditorUiState>): void;
  commitChange(): void;
  undo(): void;
  redo(): void;
  openProject(project: Project): void;
  applyClampedSheet(drawnSheet: Sheet, clampedSheet: Sheet): void;
}
export interface StoreOptions {
  initialProject: Project;
  onSaveNeeded: () => void;
}
export type UseEditorState = <Value>(
  select: (state: EditorState) => Value,
) => Value;

export interface Model {
  state: EditorState;
  historySteps: readonly string[];
  historyIndex: number;
}
export type Action = (model: Model) => Model;

export function createModel(project: Project): Model {
  return {
    state: {
      project,
      selectedCellIndex: null,
      selectedAtMs: 0,
      isEditingPhoto: false,
      photoLibraryRevision: 0,
      commitCount: 0,
      canUndo: false,
      canRedo: false,
    },
    historySteps: [],
    historyIndex: -1,
  };
}

function withState(model: Model, changes: Partial<EditorState>): Model {
  return { ...model, state: { ...model.state, ...changes } };
}

function withHistory(
  model: Model,
  historySteps: readonly string[],
  historyIndex: number,
  project: Project,
): Model {
  return {
    historySteps,
    historyIndex,
    state: {
      ...model.state,
      project,
      commitCount: model.state.commitCount + 1,
      canUndo: historyIndex > 0,
      canRedo: historyIndex < historySteps.length - 1,
    },
  };
}

function commit(model: Model): Model {
  const step = JSON.stringify(model.state.project);
  if (model.historySteps[model.historyIndex] === step) return model;
  const steps = [...model.historySteps.slice(0, model.historyIndex + 1), step];
  if (steps.length > 80) steps.shift();
  return withHistory(model, steps, steps.length - 1, model.state.project);
}

function move(model: Model, direction: -1 | 1): Model {
  const index = model.historyIndex + direction;
  const step = model.historySteps[index];
  if (step === undefined) return model;
  return withHistory(model, model.historySteps, index, JSON.parse(step));
}

function clamp(model: Model, drawn: Sheet, clamped: Sheet): Model {
  const { project } = model.state;
  if (drawn === clamped || !project.sheets.includes(drawn)) return model;
  const sheets = project.sheets.map((s) => (s === drawn ? clamped : s));
  return withState(model, { project: { ...project, sheets } });
}

/** The EditorStore methods, on top of one function that applies an Action. */
export function createMethods(send: (action: Action) => void) {
  return {
    changeProject: (change: (project: Project) => Project) =>
      send((m) => {
        const project = change(m.state.project);
        return project === m.state.project ? m : withState(m, { project });
      }),
    changeUi: (changes: Partial<EditorUiState>) =>
      send((m) => withState(m, changes)),
    commitChange: () => send(commit),
    undo: () => send((m) => move(m, -1)),
    redo: () => send((m) => move(m, 1)),
    openProject: (project: Project) => send(() => commit(createModel(project))),
    applyClampedSheet: (drawn: Sheet, clamped: Sheet) =>
      send((m) => clamp(m, drawn, clamped)),
  };
}
