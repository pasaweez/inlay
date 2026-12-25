// The Sheet with its canvas, and what lies over it.
import { ImagePlus } from 'lucide-react';
import { useEffect, useRef, type DragEvent, type RefObject } from 'react';
import { getCurrentSheet, hasPhotos } from '../domain/project.ts';
import { toCanvasPoint } from '../editor/canvasGestures.ts';
import type { Editor } from '../editor/createEditor.ts';
import { useEditor, useEditorState } from '../editor/useEditor.ts';
import {
  getCellIndexAtPoint,
  getCellRects,
} from '../geometry/sheetGeometry.ts';
import { EmptyCellPickers } from './EmptyCellPickers.tsx';
import { HoldForOriginalButton } from './HoldForOriginalButton.tsx';
import { openPhotoPicker, setCellRectReader } from './photoPicker.ts';
import {
  playSheetSlide,
  resizeSheetToStage,
  type StageElements,
} from './stageSizing.ts';

function getCurrentCellRects(editor: Editor) {
  const { project } = editor.store.getState();
  return getCellRects(
    editor.getCanvasSize(),
    getCurrentSheet(project).layoutId,
    project.sheetStyle,
    editor.getEdgeAllowance(),
  );
}

/** Where a Cell is on the screen, for the position of the file input. */
function readCellRect(
  editor: Editor,
  canvas: HTMLCanvasElement,
  cellIndex: number,
) {
  const rect = getCurrentCellRects(editor)[cellIndex];
  if (!rect) return null;
  const bounds = canvas.getBoundingClientRect();
  const scale = bounds.width / canvas.width;
  return {
    left: bounds.left + rect.x * scale,
    top: bounds.top + rect.y * scale,
    width: rect.width * scale,
    height: rect.height * scale,
  };
}

function useAttachedStage(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  elementsRef: () => StageElements,
) {
  const editor = useEditor();
  useEffect(() => {
    const canvas = canvasRef.current!;
    const elements = elementsRef();
    const detach = editor.attachStage({
      canvas,
      resizeSheetToStage: (motion) =>
        resizeSheetToStage(
          elements,
          editor.store.getState().project.sheetStyle,
          motion,
        ),
      playSheetSlide: (direction) =>
        playSheetSlide(elements.sheetBox, direction),
      onEmptyCellTap: (cellIndex) => openPhotoPicker(cellIndex, false),
    });
    setCellRectReader((cellIndex) => readCellRect(editor, canvas, cellIndex));
    const observer = new ResizeObserver(() => editor.resizeStage());
    observer.observe(elements.stage);
    return () => {
      observer.disconnect();
      detach();
    };
    // The elements stay the same as long as the component.
  }, [editor, canvasRef]);
}

/** Files dropped on a Cell go there. */
function getDropHandlers(editor: Editor, canvas: () => HTMLCanvasElement) {
  const over = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.dataset.dropping = 'true';
  };
  const leave = (event: DragEvent<HTMLDivElement>) => {
    delete event.currentTarget.dataset.dropping;
  };
  return {
    onDragOver: over,
    onDragEnter: over,
    onDragLeave: leave,
    onDrop(event: DragEvent<HTMLDivElement>) {
      event.preventDefault();
      leave(event);
      const cellIndex = getCellIndexAtPoint(
        getCurrentCellRects(editor),
        toCanvasPoint(canvas(), event),
      );
      void editor.actions.addPhotos([...event.dataTransfer.files], {
        cellIndex: Math.max(0, cellIndex ?? -1),
        isReplacing: false,
      });
    },
  };
}

function EmptyState() {
  const { store, actions } = useEditor();
  const isEmpty = useEditorState(
    (state) => !hasPhotos(getCurrentSheet(state.project)),
  );
  const getFirstEmptyIndex = () =>
    Math.max(
      0,
      getCurrentSheet(store.getState().project).cells.findIndex(
        (cell) => !cell.photoId,
      ),
    );
  return (
    <div
      className={`pointer-events-none absolute inset-0 z-2 content-center place-items-center gap-2.5 ${isEmpty ? 'grid' : 'hidden'}`}
    >
      <button
        type="button"
        className="empty-add"
        tabIndex={-1}
        onClick={() => openPhotoPicker(getFirstEmptyIndex(), false)}
      >
        <ImagePlus aria-hidden="true" className="!size-5" />
        Add photos
        <input
          type="file"
          className="overlay-input"
          accept="image/*"
          multiple
          aria-label="Add photos"
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = '';
            void actions.addPhotos(files, {
              cellIndex: getFirstEmptyIndex(),
              isReplacing: false,
            });
          }}
        />
      </button>
      <p className="m-0 rounded-full bg-[rgba(255,255,255,.85)] px-3 py-1 text-[13px] text-[#555]">
        or tap any cell
      </p>
    </div>
  );
}

export function SheetStage() {
  const editor = useEditor();
  const stageRef = useRef<HTMLElement>(null);
  const sheetBoxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const holdRef = useRef<HTMLButtonElement>(null);
  const isShowingOriginal = useEditorState((state) => state.isShowingOriginal);
  useAttachedStage(canvasRef, () => ({
    stage: stageRef.current!,
    sheetBox: sheetBoxRef.current!,
    holdButton: holdRef.current!,
  }));
  return (
    <section ref={stageRef} className="stage">
      <div
        ref={sheetBoxRef}
        data-sheet-box
        className="sheet-box"
        {...getDropHandlers(editor, () => canvasRef.current!)}
      >
        <canvas
          ref={canvasRef}
          className="absolute inset-0 block size-full touch-none"
          aria-label="Sheet canvas"
        />
        <EmptyState />
        <EmptyCellPickers />
        <div
          className={`pointer-events-none absolute top-2.5 left-2.5 flex h-6 items-center rounded-full bg-[rgba(0,0,0,.62)] px-2.5 text-[11px] font-medium tracking-[.02em] text-[#fff] [transition:opacity_.12s] ${isShowingOriginal ? 'opacity-100' : 'opacity-0'}`}
          aria-hidden="true"
        >
          Original
        </div>
      </div>
      <HoldForOriginalButton ref={holdRef} />
    </section>
  );
}
