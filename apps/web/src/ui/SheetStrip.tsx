// The small Sheets. A tap goes to a Sheet, and a tap on the Current Sheet opens its menu.
import { LayoutGrid, Plus } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MAX_SHEET_COUNT } from '../domain/catalog.ts';
import type { EditorState } from '../editor/editorStore.ts';
import { useEditor } from '../editor/useEditor.ts';
import { dropFocusInside } from './dropFocus.ts';
import { getSheetMenuItems } from './menuItems.ts';
import { openDialog, openMenu } from './openLayers.ts';
import { SheetCanvas } from './SheetCanvas.tsx';

// The thumbnails draw a moment after a change, so that they do not slow the tap.
const DRAW_DELAY_MS = 60;

const getDrawKey = (state: EditorState) =>
  `${state.commitCount} ${state.project.currentSheetIndex} ${state.photoLibraryRevision}`;

/** The Sheets as they were 60 ms after the last change that the Strip shows. */
function useStripSheets(stripRef: React.RefObject<HTMLDivElement | null>) {
  const { store } = useEditor();
  const [project, setProject] = useState(() => store.getState().project);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let lastKey = '';
    const schedule = () => {
      const state = store.getState();
      const key = getDrawKey(state);
      if (key === lastKey) return;
      lastKey = key;
      // The window grid changes at once.
      document.documentElement.classList.toggle(
        'multi',
        state.project.sheets.length > 1,
      );
      clearTimeout(timer);
      timer = setTimeout(() => {
        dropFocusInside(stripRef.current);
        setProject(store.getState().project);
      }, DRAW_DELAY_MS);
    };
    schedule();
    const unsubscribe = store.subscribe(schedule);
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [store, stripRef]);
  return project;
}

const CELL_CLASS = 'grid h-[58px] w-11 flex-none place-items-center';

export function SheetStrip() {
  const editor = useEditor();
  const ref = useRef<HTMLDivElement>(null);
  const { sheets, currentSheetIndex } = useStripSheets(ref);
  useLayoutEffect(() => {
    ref.current
      ?.querySelector('[aria-current=true]')
      ?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [sheets, currentSheetIndex]);
  const tapSheet = (sheetIndex: number, button: Element) => {
    // The live number: the Strip can be 60 ms behind.
    if (sheetIndex === editor.store.getState().project.currentSheetIndex)
      openMenu(button, getSheetMenuItems(editor));
    else editor.actions.goToSheet(sheetIndex);
  };
  const hasStrip = sheets.length > 1;
  return (
    <div ref={ref} className="strip" aria-label="Sheets">
      {hasStrip && (
        <button
          type="button"
          className="grid size-11 flex-none place-items-center rounded-[12px] text-ink-muted active:[transform:none]"
          aria-label="All sheets"
          title="All sheets"
          onClick={() => openDialog('sheetOverview')}
        >
          <LayoutGrid aria-hidden="true" />
        </button>
      )}
      {hasStrip &&
        sheets.map((sheet, index) => (
          <button
            key={sheet.id}
            type="button"
            className={`group ${CELL_CLASS} active:[transform:none]`}
            aria-current={index === currentSheetIndex}
            aria-label={`Sheet ${index + 1} of ${sheets.length}`}
            onClick={(event) => tapSheet(index, event.currentTarget)}
          >
            <SheetCanvas
              sheet={sheet}
              widthCanvasPx={68}
              className="block h-auto max-h-[51px] w-[34px] rounded-[4px] object-contain opacity-55 [aspect-ratio:var(--sheet-aspect-ratio,2/3)] [box-shadow:0_0_0_1px_var(--line)] [transition:opacity_.15s,transform_.15s_var(--ease-app)] group-aria-[current=true]:opacity-100 group-aria-[current=true]:[box-shadow:0_0_0_2px_var(--ink)] group-aria-[current=true]:[transform:scale(1.06)]"
            />
          </button>
        ))}
      {hasStrip && sheets.length < MAX_SHEET_COUNT && (
        <button
          type="button"
          className={`${CELL_CLASS} text-ink-muted active:[transform:none]`}
          aria-label="Add sheet"
          onClick={editor.actions.addSheet}
        >
          <span className="grid h-[51px] w-[34px] place-items-center rounded-[4px] border border-dashed border-ink-muted">
            <Plus aria-hidden="true" className="size-4" />
          </span>
        </button>
      )}
    </div>
  );
}
