// The tools of Photo Editing: Zoom, Fit, Center, Align, and the Swap hint.
import { Expand, Shrink } from 'lucide-react';
import { getCurrentSheet } from '../domain/project.ts';
import type { FitMode } from '../domain/types.ts';
import { useEditor, useEditorState } from '../editor/useEditor.ts';
import { measurePhotoInCell } from '../geometry/photoGeometry.ts';
import { getCellRects } from '../geometry/sheetGeometry.ts';
import { dropFocusInside } from './dropFocus.ts';
import { formatZoomPercent } from './formatValues.ts';
import { Ruler } from './Ruler.tsx';
import { LINK_CLASS, SubRow, SubText, TOOL_ROW_CLASS } from './SubRow.tsx';
import { ALIGN_BUTTONS } from './toolDefinitions.ts';

const ZOOM_INPUT = {
  unitLabel: '%',
  decimalCount: 0,
  buttonStep: 10,
  toTyped: (zoomPercent: number) => zoomPercent,
  fromTyped: (zoomPercent: number) => zoomPercent,
};

function ZoomPanel({ cellIndex }: { cellIndex: number }) {
  const { store, actions } = useEditor();
  const zoomPercent = useEditorState((state) =>
    Math.round(
      (getCurrentSheet(state.project).cells[cellIndex]?.zoomRatio ?? 1) * 100,
    ),
  );
  return (
    <>
      <SubRow>
        <SubText>Zoom</SubText>
      </SubRow>
      <Ruler
        name="Zoom"
        value={zoomPercent}
        minValue={100}
        maxValue={600}
        stepValue={1}
        defaultValue={100}
        detentValue={100}
        labelledValues={[100, 200, 300, 400, 500, 600]}
        cssPxPerValue={1.4}
        formatValue={formatZoomPercent}
        typedInput={ZOOM_INPUT}
        onChange={(value) => actions.setZoom(value / 100)}
        onCommit={store.commitChange}
      />
    </>
  );
}

/** True when Fill and Fit would show the same. */
function useIsSameInBothModes(cellIndex: number): boolean {
  const { photoLibrary, getCanvasSize, getEdgeAllowance } = useEditor();
  return useEditorState(({ project }) => {
    const sheet = getCurrentSheet(project);
    const cell = sheet.cells[cellIndex];
    const photo = cell?.photoId
      ? photoLibrary.previewSource.getPhoto(cell.photoId)
      : undefined;
    const rect = getCellRects(
      getCanvasSize(),
      sheet.layoutId,
      project.sheetStyle,
      getEdgeAllowance(),
    )[cellIndex];
    if (!cell || !photo?.sizePhotoPx || !rect) return false;
    return (
      measurePhotoInCell(photo.sizePhotoPx, cell, rect).fillToFitRatio < 1.01
    );
  });
}

const FIT_OPTIONS = [
  { mode: 'fill', name: 'Fill', label: 'Fill the cell', icon: Expand },
  { mode: 'fit', name: 'Fit', label: 'Fit the whole photo', icon: Shrink },
] as const;

function getFitText(isSame: boolean, fitMode: FitMode): string {
  if (isSame) return 'This photo already fits its cell.';
  return fitMode === 'fit'
    ? 'Shows the whole photo.'
    : 'Fills the cell. Edges may be cropped.';
}

function FitPanel({ cellIndex }: { cellIndex: number }) {
  const { actions } = useEditor();
  const fitMode = useEditorState(
    (state) => getCurrentSheet(state.project).cells[cellIndex]?.fitMode,
  );
  const isSame = useIsSameInBothModes(cellIndex);
  const mode = fitMode ?? 'fill';
  const andDropFocus = (action: () => void) => () => {
    action();
    dropFocusInside(document.activeElement);
  };
  return (
    <>
      <SubRow>
        <SubText aria-live="polite">{getFitText(isSame, mode)}</SubText>
        <button
          type="button"
          className={LINK_CLASS}
          aria-label={`Apply ${mode === 'fit' ? 'Fit' : 'Fill'} to all photos`}
          onClick={andDropFocus(() => actions.setFitModeForAllCells(mode))}
        >
          Apply to all
        </button>
      </SubRow>
      <div className={`${TOOL_ROW_CLASS} !justify-center`}>
        <div className="inline-grid grid-flow-col rounded-full bg-surface-pressed p-[3px]">
          {FIT_OPTIONS.map(({ mode: option, name, label, icon: Icon }) => (
            <button
              key={option}
              type="button"
              className="inline-flex h-9 min-w-[132px] items-center justify-center gap-2 rounded-full px-4 text-[13px] font-medium text-ink-muted [transition:background_.2s,color_.2s,box-shadow_.2s] aria-pressed:bg-surface-raised aria-pressed:text-ink aria-pressed:[box-shadow:0_1px_2px_rgba(0,0,0,.15)]"
              aria-pressed={mode === option}
              aria-label={label}
              onClick={andDropFocus(() =>
                actions.setFitMode(cellIndex, option),
              )}
            >
              <Icon aria-hidden="true" className="size-[18px]" />
              {name}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

function AlignPanel() {
  const { actions } = useEditor();
  return (
    <>
      <SubRow>
        <button
          type="button"
          className={LINK_CLASS}
          onClick={() => actions.alignPhoto('centerHorizontally')}
        >
          Center horizontally
        </button>
        <button
          type="button"
          className={LINK_CLASS}
          onClick={() => actions.alignPhoto('centerVertically')}
        >
          Center vertically
        </button>
      </SubRow>
      <div className={`${TOOL_ROW_CLASS} !gap-1`}>
        {ALIGN_BUTTONS.map(({ target, name, column, row }) => (
          <button
            key={target}
            type="button"
            className="grid size-[34px] flex-none place-items-center rounded-[10px] bg-surface-raised [box-shadow:0_0_0_1px_var(--line)_inset] wide:bg-surface"
            aria-label={name}
            title={name}
            onClick={() => actions.alignPhoto(target)}
          >
            <i
              className="align-dot"
              style={{ '--x': column, '--y': row } as object}
            />
          </button>
        ))}
      </div>
    </>
  );
}

function Hint({ text }: { text: string }) {
  return (
    <>
      <SubRow>
        <SubText>{text}</SubText>
      </SubRow>
      <div className={TOOL_ROW_CLASS} />
    </>
  );
}

export function PhotoToolPanel() {
  const cellIndex = useEditorState((state) => state.selectedCellIndex);
  const photoTool = useEditorState((state) => state.photoTool);
  const isSwapMode = useEditorState((state) => state.isSwapMode);
  if (cellIndex === null) return null;
  if (isSwapMode) return <Hint text="Tap another cell to swap" />;
  if (photoTool === 'zoom') return <ZoomPanel cellIndex={cellIndex} />;
  if (photoTool === 'fit') return <FitPanel cellIndex={cellIndex} />;
  if (photoTool === 'align') return <AlignPanel />;
  return <Hint text="Photo centered in its cell" />;
}
