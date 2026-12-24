// Option B.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { emptyProject, getCanvasSize, installHook } from './setup';
import { createExternalStore } from './store/externalStore';
import { createUseExternalState } from './store/useExternalState';
import { App, Counted, type Editor } from './ui';

const store = createExternalStore({
  initialProject: emptyProject,
  onSaveNeeded: () => {},
});
const editor: Editor = {
  store,
  useEditorState: createUseExternalState(store),
  engine: null,
};
// The history is private. Count the steps by walking back and forth.
installHook(editor, () => {
  let back = 0;
  while (store.getState().canUndo) (store.undo(), back++);
  let total = 1;
  while (store.getState().canRedo) (store.redo(), total++);
  for (let i = total - 1; i > back; i--) store.undo();
  return total;
});
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Counted>
      <App editor={editor} canvasSize={getCanvasSize()} />
    </Counted>
  </StrictMode>,
);
