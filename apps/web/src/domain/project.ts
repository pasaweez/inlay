import {
  getLayout,
  NEUTRAL_ADJUSTMENTS,
  NEW_PROJECT_SHEET_STYLE,
} from './catalog.ts';
import type {
  Cell,
  FitMode,
  LayoutId,
  PhotoTransform,
  Project,
  Sheet,
} from './types.ts';

// The shape of the old ids, so that saved data looks the same.
export function createId(prefix: 's' | 'i' | 't'): string {
  return (
    prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
  );
}

export function createProject(): Project {
  return {
    sheets: [createSheet('g4', NEW_PROJECT_SHEET_STYLE.defaultFitMode)],
    currentSheetIndex: 0,
    sheetStyle: NEW_PROJECT_SHEET_STYLE,
    adjustments: NEUTRAL_ADJUSTMENTS,
  };
}

export function createSheet(layoutId: LayoutId, fitMode: FitMode): Sheet {
  return {
    id: createId('s'),
    layoutId,
    cells: getLayout(layoutId).cellRectsLayoutFraction.map(() =>
      createCell(fitMode),
    ),
  };
}

/** An empty Cell with Zoom 1, Offset 0, no rotation, and no flips. */
export function createCell(fitMode: FitMode): Cell {
  return {
    photoId: null,
    offsetXCellFraction: 0,
    offsetYCellFraction: 0,
    zoomRatio: 1,
    rotationDeg: 0,
    isFlippedHorizontally: false,
    isFlippedVertically: false,
    fitMode,
  };
}

/** Removes the Photo. Keeps only the Fit Mode of the Cell. */
export function emptyCell(cell: Cell): Cell {
  return createCell(cell.fitMode);
}

export function getPhotoTransform(cell: Cell): PhotoTransform {
  return {
    offsetXCellFraction: cell.offsetXCellFraction,
    offsetYCellFraction: cell.offsetYCellFraction,
    zoomRatio: cell.zoomRatio,
    rotationDeg: cell.rotationDeg,
    isFlippedHorizontally: cell.isFlippedHorizontally,
    isFlippedVertically: cell.isFlippedVertically,
    fitMode: cell.fitMode,
  };
}

/** Moves the filled Cells, in order, to the front of a new Layout. Extra Photos drop out. */
export function refillLayout(
  cells: readonly Cell[],
  layoutId: LayoutId,
  fitMode: FitMode,
): readonly Cell[] {
  const filledCells = cells.filter((cell) => cell.photoId !== null);
  return getLayout(layoutId).cellRectsLayoutFraction.map(
    (_, cellIndex) => filledCells[cellIndex] ?? createCell(fitMode),
  );
}

export function hasPhotos(sheet: Sheet): boolean {
  return sheet.cells.some((cell) => cell.photoId !== null);
}

export function getCurrentSheet(project: Project): Sheet {
  return project.sheets[project.currentSheetIndex];
}
