// Option B: the hook.
import { useSyncExternalStore } from 'react';
import type { EditorState, EditorStore, UseEditorState } from './core';

export function createUseExternalState(store: EditorStore): UseEditorState {
  return function useEditorState<Value>(select: (s: EditorState) => Value) {
    return useSyncExternalStore(store.subscribe, () =>
      select(store.getState()),
    );
  };
}
