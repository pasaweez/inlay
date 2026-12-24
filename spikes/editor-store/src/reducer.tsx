// Option A.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { emptyProject, getCanvasSize, installHook } from './setup';
import { ReducerRoot, useReducerState } from './store/ReducerRoot';
import { createReducerStore } from './store/reducerStore';
import { App, Counted, type Editor } from './ui';

const store = createReducerStore({
  initialProject: emptyProject,
  onSaveNeeded: () => {},
});
const editor: Editor = {
  store,
  useEditorState: useReducerState,
  engine: null,
};
installHook(editor, () => store.getModel().historySteps.length);
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Counted>
      <ReducerRoot store={store}>
        <App editor={editor} canvasSize={getCanvasSize()} />
      </ReducerRoot>
    </Counted>
  </StrictMode>,
);
