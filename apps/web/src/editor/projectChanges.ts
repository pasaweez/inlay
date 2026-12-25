// Pure changes of a Project. Each one returns the same object when nothing changed.
import {
  createCell,
  createId,
  createSheet,
  emptyCell,
  getCurrentSheet,
  hasPhotos,
  refillLayout,
} from '../domain/project.ts';
import { getPaperSize } from '../domain/paper.ts';
import type {
  Cell,
  EdgeAllowance,
  FitMode,
  LayoutId,
  PaperSizeId,
  PhotoId,
  PhotoSource,
  Project,
  Sheet,
  SheetId,
  SizeCanvasPx,
} from '../domain/types.ts';
import {
  clampOffset,
  getAlignedTransform,
  measurePhotoInCell,
  type AlignTarget,
  type PhotoMeasure,
} from '../geometry/photoGeometry.ts';
import { getCellRects, type CellRect } from '../geometry/sheetGeometry.ts';
import { getReadyPhotoCell } from './editorStore.ts';

/** Changes one Cell of the Current Sheet. */
export function changeCell(
  project: Project,
  cellIndex: number,
  change: (cell: Cell) => Cell,
): Project {
  const sheet = getCurrentSheet(project);
  const cell = sheet.cells[cellIndex];
  if (!cell) return project;
  const changed = change(cell);
  if (changed === cell) return project;
  return replaceCurrentSheet(project, {
    ...sheet,
    cells: sheet.cells.with(cellIndex, changed),
  });
}

function replaceCurrentSheet(project: Project, sheet: Sheet): Project {
  const sheets = project.sheets.with(project.currentSheetIndex, sheet);
  return { ...project, sheets };
}

export function changeLayout(project: Project, layoutId: LayoutId): Project {
  const sheet = getCurrentSheet(project);
  const { defaultFitMode } = project.sheetStyle;
  const cells = refillLayout(sheet.cells, layoutId, defaultFitMode);
  return replaceCurrentSheet(project, { ...sheet, layoutId, cells });
}

export function swapCells(
  project: Project,
  firstCellIndex: number,
  secondCellIndex: number,
): Project {
  const sheet = getCurrentSheet(project);
  const first = sheet.cells[firstCellIndex];
  const second = sheet.cells[secondCellIndex];
  if (!first || !second) return project;
  const cells = sheet.cells
    .with(firstCellIndex, second)
    .with(secondCellIndex, first);
  return replaceCurrentSheet(project, { ...sheet, cells });
}

// Zoom and Offset mean something else in the other Fit Mode, so they start again.
function withFitMode(cell: Cell, fitMode: FitMode): Cell {
  if (cell.fitMode === fitMode) return cell;
  return {
    ...cell,
    fitMode,
    zoomRatio: 1,
    offsetXCellFraction: 0,
    offsetYCellFraction: 0,
  };
}

export function setFitMode(
  project: Project,
  cellIndex: number,
  fitMode: FitMode,
): Project {
  return changeCell(project, cellIndex, (cell) => withFitMode(cell, fitMode));
}

/** Also sets the Fit Mode for Photos that come later. */
export function setFitModeForAllCells(
  project: Project,
  fitMode: FitMode,
): Project {
  const sheets = project.sheets.map((sheet) =>
    sheet.cells.every((cell) => cell.fitMode === fitMode)
      ? sheet
      : {
          ...sheet,
          cells: sheet.cells.map((cell) => withFitMode(cell, fitMode)),
        },
  );
  return {
    ...project,
    sheets,
    sheetStyle: { ...project.sheetStyle, defaultFitMode: fitMode },
  };
}

export function centerPhoto(project: Project, cellIndex: number): Project {
  return changeCell(project, cellIndex, (cell) => ({
    ...cell,
    offsetXCellFraction: 0,
    offsetYCellFraction: 0,
  }));
}

/** A quarter turn counterclockwise. The Photo goes back to the center. */
export function rotatePhoto(project: Project, cellIndex: number): Project {
  return changeCell(project, cellIndex, (cell) => ({
    ...cell,
    rotationDeg: ((cell.rotationDeg + 270) % 360) as Cell['rotationDeg'],
    offsetXCellFraction: 0,
    offsetYCellFraction: 0,
  }));
}

export function flipPhoto(
  project: Project,
  cellIndex: number,
  direction: 'horizontal' | 'vertical',
): Project {
  const name =
    direction === 'horizontal'
      ? 'isFlippedHorizontally'
      : 'isFlippedVertically';
  return changeCell(project, cellIndex, (cell) => ({
    ...cell,
    [name]: !cell[name],
  }));
}

export function removePhoto(project: Project, cellIndex: number): Project {
  return changeCell(project, cellIndex, emptyCell);
}

/** A Photo from the Photo Library starts centered, with no rotation or flips. */
export function putPhotoInCell(
  project: Project,
  cellIndex: number,
  photoId: PhotoId,
): Project {
  return changeCell(project, cellIndex, (cell) => ({
    ...emptyCell(cell),
    photoId,
  }));
}

/** Where "Add photos" and a tap in the Photo Library put a Photo. null when the Sheet is full. */
export function findEmptyCellIndex(sheet: Sheet): number | null {
  const cellIndex = sheet.cells.findIndex((cell) => cell.photoId === null);
  return cellIndex < 0 ? null : cellIndex;
}

export function createDuplicateSheet(sheet: Sheet): Sheet {
  return { ...sheet, id: createId('s') };
}

/** Puts the Sheet after the Current Sheet. The Current Sheet stays the same. */
export function insertSheet(project: Project, sheet: Sheet): Project {
  const sheets = project.sheets.toSpliced(
    project.currentSheetIndex + 1,
    0,
    sheet,
  );
  return { ...project, sheets };
}

export function moveSheet(
  project: Project,
  direction: 'left' | 'right',
): Project {
  const { currentSheetIndex, sheets } = project;
  const newIndex = currentSheetIndex + (direction === 'left' ? -1 : 1);
  if (newIndex < 0 || newIndex >= sheets.length) return project;
  return {
    ...project,
    currentSheetIndex: newIndex,
    sheets: sheets
      .with(currentSheetIndex, sheets[newIndex])
      .with(newIndex, sheets[currentSheetIndex]),
  };
}

/** The only Sheet becomes empty. Else the Sheet before the deleted one shows. */
export function deleteSheet(project: Project): Project {
  const { sheets, currentSheetIndex, sheetStyle } = project;
  if (sheets.length === 1) {
    const { layoutId } = sheets[0];
    return {
      ...project,
      sheets: [createSheet(layoutId, sheetStyle.defaultFitMode)],
    };
  }
  return {
    ...project,
    sheets: sheets.toSpliced(currentSheetIndex, 1),
    currentSheetIndex: Math.max(0, currentSheetIndex - 1),
  };
}

export function clearSheet(project: Project): Project {
  const sheet = getCurrentSheet(project);
  return replaceCurrentSheet(project, {
    ...sheet,
    cells: sheet.cells.map(emptyCell),
  });
}

/** For the Undo of "Clear sheet". null when the Sheet is gone or has another number of Cells. */
export function restoreClearedCells(
  project: Project,
  sheetId: SheetId,
  cells: readonly Cell[],
): Project | null {
  const sheetIndex = project.sheets.findIndex((sheet) => sheet.id === sheetId);
  const sheet = project.sheets[sheetIndex];
  if (!sheet || sheet.cells.length !== cells.length) return null;
  return {
    ...project,
    sheets: project.sheets.with(sheetIndex, { ...sheet, cells }),
    currentSheetIndex: sheetIndex,
  };
}

export function setPaper(
  project: Project,
  paper: { paperSizeId?: PaperSizeId; isLandscape?: boolean },
): Project {
  const sheetStyle = { ...project.sheetStyle, ...paper };
  const size = getPaperSize(sheetStyle.paperSizeId);
  // Square paper has no Landscape.
  if (size.portraitWidthMm === size.portraitHeightMm)
    sheetStyle.isLandscape = false;
  return { ...project, sheetStyle };
}

/** A file that cannot be opened leaves a new Cell, with no Fit Mode, rotation, or flips of its own. */
export function discardPhoto(project: Project, photoId: PhotoId): Project {
  return mapCells(project, (cell) =>
    cell.photoId === photoId
      ? createCell(project.sheetStyle.defaultFitMode)
      : cell,
  );
}

/** For the start: a Cell whose Photo is not in storage becomes empty. */
export function emptyCellsWithoutPhoto(
  project: Project,
  photos: PhotoSource,
): Project {
  return mapCells(project, (cell) =>
    cell.photoId !== null && !photos.getPhoto(cell.photoId)
      ? emptyCell(cell)
      : cell,
  );
}

function mapCells(project: Project, change: (cell: Cell) => Cell): Project {
  const sheets = project.sheets.map((sheet) => {
    const cells = sheet.cells.map(change);
    const hasChange = cells.some((cell, i) => cell !== sheet.cells[i]);
    return hasChange ? { ...sheet, cells } : sheet;
  });
  const hasChange = sheets.some((sheet, i) => sheet !== project.sheets[i]);
  return hasChange ? { ...project, sheets } : project;
}

export function isAnySheetFilled(project: Project): boolean {
  return project.sheets.some(hasPhotos);
}

/** The preview canvas and the Edge Allowance decide where the Cells are. */
export interface PreviewGeometry {
  canvasSize: SizeCanvasPx;
  edgeAllowance: EdgeAllowance;
}

/** Empty before the Stage is attached, because the canvas has no size then. */
export function getCurrentCellRects(
  project: Project,
  { canvasSize, edgeAllowance }: PreviewGeometry,
): readonly CellRect[] {
  if (!canvasSize.width || !canvasSize.height) return [];
  const { layoutId } = getCurrentSheet(project);
  return getCellRects(canvasSize, layoutId, project.sheetStyle, edgeAllowance);
}

/** The measure of a loaded Photo in its Cell on the Preview. null when there is none. */
export function measureReadyPhoto(
  project: Project,
  cellIndex: number,
  photos: PhotoSource,
  geometry: PreviewGeometry,
): { cell: Cell; cellRect: CellRect; measure: PhotoMeasure } | null {
  const ready = getReadyPhotoCell(project, cellIndex, photos);
  const cellRect = getCurrentCellRects(project, geometry)[cellIndex];
  if (!ready || !cellRect) return null;
  const { cell, sizePhotoPx } = ready;
  const measure = measurePhotoInCell(sizePhotoPx, cell, cellRect);
  return { cell, cellRect, measure };
}

/** Sets the Zoom and brings the Offset back inside its limit at that Zoom. */
export function zoomPhoto(
  project: Project,
  cellIndex: number,
  zoomRatio: number,
  photos: PhotoSource,
  geometry: PreviewGeometry,
): Project {
  const zoomed = changeCell(project, cellIndex, (cell) =>
    cell.zoomRatio === zoomRatio ? cell : { ...cell, zoomRatio },
  );
  const found = measureReadyPhoto(zoomed, cellIndex, photos, geometry);
  if (!found) return zoomed;
  return changeCell(zoomed, cellIndex, (cell) => {
    const clamped = clampOffset(cell, found.measure);
    return clamped === cell ? cell : { ...cell, ...clamped };
  });
}

/** `from` is the Cell clamped before the move, which is where the animation starts. */
export function alignPhoto(
  project: Project,
  cellIndex: number,
  target: AlignTarget,
  photos: PhotoSource,
  geometry: PreviewGeometry,
): { project: Project; from: Cell } | null {
  const found = measureReadyPhoto(project, cellIndex, photos, geometry);
  if (!found) return null;
  const { cell, measure } = found;
  const from = { ...cell, ...clampOffset(cell, measure) };
  const aligned = getAlignedTransform(cell, measure, target);
  return {
    project: changeCell(project, cellIndex, () => ({ ...cell, ...aligned })),
    from,
  };
}
