// Option A: the wrapper around dispatch. It holds the outside copy of the newest
// state, because gestures and the draw loop read it between renders.
import {
  createMethods,
  createModel,
  type Action,
  type EditorStore,
  type Model,
  type StoreOptions,
} from './core';

export interface ReducerStore extends EditorStore {
  /** The root component gives its dispatch here. Returns the disconnect. */
  connect(dispatch: (model: Model) => void): () => void;
  getModel(): Model;
}

export function createReducerStore(options: StoreOptions): ReducerStore {
  let model = createModel(options.initialProject);
  let dispatch: ((model: Model) => void) | null = null;
  const listeners = new Set<() => void>();
  function send(action: Action) {
    // The action runs here, once. A second run in React would make other
    // Sheet objects, and applyClampedSheet compares objects.
    const next = action(model);
    if (next === model) return;
    const isSaveNeeded = next.state.commitCount !== model.state.commitCount;
    model = next;
    dispatch?.(next);
    listeners.forEach((listener) => listener());
    if (isSaveNeeded) options.onSaveNeeded();
  }
  return {
    ...createMethods(send),
    getState: () => model.state,
    getModel: () => model,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    connect(reactDispatch) {
      dispatch = reactDispatch;
      dispatch(model); // changes from before the root mounted
      return () => void (dispatch = null);
    },
  };
}
