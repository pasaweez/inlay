import { MAX_SHEET_COUNT } from '../domain/catalog.ts';
import { createSheet, emptyCell } from '../domain/project.ts';
import type {
  Cell,
  PhotoId,
  Project,
  Sheet,
  SheetId,
} from '../domain/types.ts';

export interface PlacedPhoto {
  photoId: PhotoId;
  sheetId: SheetId;
  cellIndex: number;
}
export interface PlacePhotosResult {
  project: Project;
  placedPhotos: readonly PlacedPhoto[];
  addedSheetCount: number;
  /** Photos that found no Cell because the Project has 24 Sheets. */
  unplacedPhotoCount: number;
}
/** Pure. The caller starts the fades and shows the Toast. */
export function placePhotos(
  project: Project,
  photoIds: readonly PhotoId[],
  options: {
    firstCellIndex: number;
    isReplacingFirstCell: boolean;
  },
): PlacePhotosResult {
  const sheets: Sheet[] = [...project.sheets];
  const placedPhotos: PlacedPhoto[] = [];
  let sheetIndex = project.currentSheetIndex;
  let cellIndex = Math.max(0, options.firstCellIndex);
  // Only the first Photo replaces.
  let isReplacing = options.isReplacingFirstCell;

  const isReplacedCell = () =>
    isReplacing &&
    sheetIndex === project.currentSheetIndex &&
    cellIndex === options.firstCellIndex;

  /** Goes forward only. A full Sheet gets a new one right after it, not the next one that exists. */
  function moveToFreeCell(): boolean {
    for (;;) {
      const { cells, layoutId } = sheets[sheetIndex];
      while (
        cellIndex < cells.length &&
        cells[cellIndex].photoId !== null &&
        !isReplacedCell()
      )
        cellIndex++;
      if (cellIndex < cells.length) return true;
      if (sheets.length >= MAX_SHEET_COUNT) return false;
      const sheet = createSheet(layoutId, project.sheetStyle.defaultFitMode);
      sheets.splice(sheetIndex + 1, 0, sheet);
      sheetIndex++;
      cellIndex = 0;
    }
  }

  for (const photoId of photoIds) {
    if (!moveToFreeCell()) break;
    const sheet = sheets[sheetIndex];
    const cell = sheet.cells[cellIndex];
    const emptied = isReplacedCell() ? recenter(cell) : emptyCell(cell);
    sheets[sheetIndex] = {
      ...sheet,
      cells: sheet.cells.with(cellIndex, { ...emptied, photoId }),
    };
    placedPhotos.push({ photoId, sheetId: sheet.id, cellIndex });
    cellIndex++;
    isReplacing = false;
  }

  return {
    project: { ...project, sheets },
    placedPhotos,
    addedSheetCount: sheets.length - project.sheets.length,
    unplacedPhotoCount: photoIds.length - placedPhotos.length,
  };
}

/** A new Photo keeps the rotation, flips, and Fit Mode, but its Offset and Zoom start again. */
function recenter(cell: Cell): Cell {
  return {
    ...cell,
    offsetXCellFraction: 0,
    offsetYCellFraction: 0,
    zoomRatio: 1,
  };
}
