import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createEditor } from './editor/createEditor.ts';
import { EditorContext } from './editor/useEditor.ts';
import { installTestHook } from './testing/testHook.ts';
import { App } from './ui/App.tsx';
import { closeTopLayer, hasOpenDialog } from './ui/openLayers.ts';
import { showToast } from './ui/Toast.tsx';
import './styles.css';

// Outside React: StrictMode must not make two Editors.
const editor = createEditor({ showToast, closeTopLayer, hasOpenDialog });
if (new URLSearchParams(location.search).has('test')) installTestHook(editor);

// A canvas does not wait for a font: without this, a test sheet could be drawn in another one.
// 600 is made from the loaded 500, as in the old app, which loads only 400 and 500.
void document.fonts.load("400 24px 'IBM Plex Mono'");
void document.fonts.load("600 24px 'IBM Plex Mono'");

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <EditorContext value={editor}>
      <App />
    </EditorContext>
  </StrictMode>,
);
