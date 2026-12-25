import { Plus } from 'lucide-react';
import { MAX_SHEET_COUNT } from '../domain/catalog.ts';
import { useEditor, useEditorState } from '../editor/useEditor.ts';
import { Dialog } from './Dialog.tsx';
import { closeDialog } from './openLayers.ts';
import { SheetCanvas } from './SheetCanvas.tsx';

const ITEM_CLASS =
  'group grid justify-items-center gap-1.5 text-[13px] text-ink-muted aria-[current=true]:font-medium aria-[current=true]:text-ink';

function SheetGrid() {
  const { actions } = useEditor();
  const { sheets, currentSheetIndex } = useEditorState(
    (state) => state.project,
  );
  const pick = (action: () => void) => () => {
    closeDialog('sheetOverview');
    action();
  };
  return (
    <div className="mt-1 grid grid-cols-3 gap-3">
      {sheets.map((sheet, index) => (
        <button
          key={sheet.id}
          type="button"
          className={ITEM_CLASS}
          aria-current={index === currentSheetIndex}
          aria-label={`Sheet ${index + 1}`}
          onClick={pick(() => actions.goToSheet(index))}
        >
          <SheetCanvas
            sheet={sheet}
            widthCanvasPx={160}
            className="block h-auto w-full rounded-[4px] [aspect-ratio:var(--sheet-aspect-ratio,2/3)] [box-shadow:0_0_0_1px_var(--line)] group-aria-[current=true]:[box-shadow:0_0_0_2px_var(--ink)]"
          />
          {index + 1}
        </button>
      ))}
      {sheets.length < MAX_SHEET_COUNT && (
        <button
          type="button"
          className={ITEM_CLASS}
          aria-label="Add sheet"
          onClick={pick(actions.addSheet)}
        >
          <span className="grid w-full place-items-center rounded-[4px] border border-dashed border-ink-muted [aspect-ratio:var(--sheet-aspect-ratio,2/3)]">
            <Plus aria-hidden="true" />
          </span>
          Add
        </button>
      )}
    </div>
  );
}

export function SheetOverviewDialog() {
  return (
    <Dialog dialogId="sheetOverview" title="Sheets">
      <SheetGrid />
    </Dialog>
  );
}
