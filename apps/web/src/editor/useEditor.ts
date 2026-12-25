import {
  createContext,
  useContext,
  useSyncExternalStore,
  type Context,
} from 'react';
import type { Editor } from './createEditor.ts';
import type { EditorState } from './editorStore.ts';

/** main.tsx gives the Editor object here. */
export const EditorContext: Context<Editor | null> =
  createContext<Editor | null>(null);

/** Throws when there is no EditorContext around the component. */
export function useEditor(): Editor {
  const editor = useContext(EditorContext);
  if (!editor) throw new Error('No EditorContext around this component');
  return editor;
}

/** The only React hook for editor state. A component renders again only when the selected value changes. */
export function useEditorState<Value>(
  select: (state: EditorState) => Value,
): Value {
  const { store } = useEditor();
  // The store is a plain object with closures, so subscribe needs no `this`.
  // oxlint-disable-next-line typescript/unbound-method
  return useSyncExternalStore(store.subscribe, () => select(store.getState()));
}
