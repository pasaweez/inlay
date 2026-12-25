import type { PhotoSource } from '../domain/types.ts';
import type { EditorActions } from './editorActions.ts';
import { getReadyPhotoCell, type EditorStore } from './editorStore.ts';

interface ShortcutOptions {
  store: EditorStore;
  actions: EditorActions;
  photos: PhotoSource;
  closeTopLayer: () => boolean;
  hasOpenDialog: () => boolean;
}

/** Window listeners for \, F, Undo, Redo, and Escape. Returns the function that removes them. */
export function attachKeyboardShortcuts(options: ShortcutOptions): () => void {
  const { actions } = options;
  const listeners = new AbortController();
  const { signal } = listeners;
  addEventListener('keydown', (event) => pressKey(options, event), { signal });
  addEventListener(
    'keyup',
    (event) => {
      if (event.key === '\\') actions.setIsShowingOriginal(false);
    },
    { signal },
  );
  // The keyup is lost when the window loses focus.
  addEventListener('blur', () => actions.setIsShowingOriginal(false), {
    signal,
  });
  return () => listeners.abort();
}

function isTypingTarget(target: EventTarget | null): boolean {
  const tagName = (target as { tagName?: string } | null)?.tagName ?? '';
  return /INPUT|SELECT|TEXTAREA/.test(tagName);
}

function pressKey(options: ShortcutOptions, event: KeyboardEvent): void {
  const { actions } = options;
  const isTyping = isTypingTarget(event.target);
  if (event.key === '\\' && !isTyping && !event.repeat) {
    actions.setIsShowingOriginal(true);
    return;
  }
  if (!isTyping && isFitModeKey(event) && toggleFitMode(options)) {
    event.preventDefault();
    return;
  }
  const isUndoKey =
    (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z';
  if (isUndoKey && !isTyping) {
    event.preventDefault();
    if (event.shiftKey) actions.redo();
    else actions.undo();
  }
  if (event.key === 'Escape') pressEscape(options);
}

function isFitModeKey(event: KeyboardEvent): boolean {
  return (
    (event.key === 'f' || event.key === 'F') &&
    !event.repeat &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey
  );
}

/** False when there is no loaded Photo to change, or a Dialog is open. */
function toggleFitMode(options: ShortcutOptions): boolean {
  const { store, actions, photos, hasOpenDialog } = options;
  const { project, selectedCellIndex } = store.getState();
  const ready = getReadyPhotoCell(project, selectedCellIndex, photos);
  if (selectedCellIndex === null || !ready || hasOpenDialog()) return false;
  const fitMode = ready.cell.fitMode === 'fit' ? 'fill' : 'fit';
  actions.setFitMode(selectedCellIndex, fitMode);
  return true;
}

/** Closes one thing at a time: what is open on top, and then the selection. */
function pressEscape(options: ShortcutOptions): void {
  if (options.closeTopLayer()) return;
  if (options.store.getState().selectedCellIndex !== null)
    options.actions.selectCell(null);
}
