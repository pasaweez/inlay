// An invisible file input over each empty Cell, so that a tap on it opens the file dialog.
import { getCurrentSheet } from '../domain/project.ts';
import type { EditorState } from '../editor/editorStore.ts';
import { useEditor, useEditorState } from '../editor/useEditor.ts';
import { getCellRects } from '../geometry/sheetGeometry.ts';
import { sheetSizeStore } from './sheetSize.ts';

/** A text, so that the pickers render only when a box changes. */
function usePickerBoxes(): string {
  const { photoLibrary, getEdgeAllowance } = useEditor();
  const size = sheetSizeStore.use();
  return useEditorState((state: EditorState) => {
    const { project, selectedCellIndex, isSwapMode } = state;
    const sheet = getCurrentSheet(project);
    const selected = sheet.cells[selectedCellIndex ?? -1]?.photoId;
    const isEditing =
      selected &&
      photoLibrary.previewSource.getPhoto(selected)?.status === 'ready';
    if (isEditing || isSwapMode || !size.widthCanvasPx) return '[]';
    const canvasSize = {
      width: size.widthCanvasPx,
      height: size.heightCanvasPx,
    };
    const scale = size.widthCssPx / size.widthCanvasPx;
    const boxes = getCellRects(
      canvasSize,
      sheet.layoutId,
      project.sheetStyle,
      getEdgeAllowance(),
    ).flatMap((rect, cellIndex) =>
      sheet.cells[cellIndex]?.photoId
        ? []
        : [
            {
              cellIndex,
              left: rect.x * scale,
              top: rect.y * scale,
              width: rect.width * scale,
              height: rect.height * scale,
            },
          ],
    );
    return JSON.stringify(boxes);
  });
}

export function EmptyCellPickers() {
  const { actions } = useEditor();
  const boxes = JSON.parse(usePickerBoxes()) as {
    cellIndex: number;
    left: number;
    top: number;
    width: number;
    height: number;
  }[];
  return (
    <div className="pointer-events-none absolute inset-0 z-1">
      {boxes.map(({ cellIndex, ...box }) => (
        <input
          key={cellIndex}
          type="file"
          className="overlay-input pointer-events-auto"
          style={box}
          accept="image/*"
          multiple
          aria-label={`Add photos to cell ${cellIndex + 1}`}
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = '';
            void actions.addPhotos(files, { cellIndex, isReplacing: false });
          }}
        />
      ))}
    </div>
  );
}
