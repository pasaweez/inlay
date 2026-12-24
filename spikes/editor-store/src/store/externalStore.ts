// Option B: a plain object with listeners.
import {
  createMethods,
  createModel,
  type Action,
  type EditorStore,
  type StoreOptions,
} from './core';

export function createExternalStore(options: StoreOptions): EditorStore {
  let model = createModel(options.initialProject);
  const listeners = new Set<() => void>();
  function send(action: Action) {
    const next = action(model);
    if (next === model) return;
    const isSaveNeeded = next.state.commitCount !== model.state.commitCount;
    model = next;
    listeners.forEach((listener) => listener());
    if (isSaveNeeded) options.onSaveNeeded();
  }
  return {
    ...createMethods(send),
    getState: () => model.state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
