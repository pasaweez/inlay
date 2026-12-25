import { clampNumber } from '../domain/numbers.ts';
import type {
  FitMode,
  PhotoSource,
  PhotoTransform,
  Sheet,
  SizePhotoPx,
} from '../domain/types.ts';
import type { CellRect } from './sheetGeometry.ts';

export interface PhotoMeasure {
  canvasPxPerPhotoPx: number;
  offsetLimitXCellFraction: number;
  offsetLimitYCellFraction: number;
  isAtLeastCellWidth: boolean;
  isAtLeastCellHeight: boolean;
  /** Draw Scale in Fill divided by Draw Scale in Fit. 1 means both look the same. */
  fillToFitRatio: number;
}
export type AlignTarget =
  | 'topLeft'
  | 'top'
  | 'topRight'
  | 'left'
  | 'center'
  | 'right'
  | 'bottomLeft'
  | 'bottom'
  | 'bottomRight'
  | 'centerHorizontally'
  | 'centerVertically';

export function measurePhotoInCell(
  photoSize: SizePhotoPx,
  transform: PhotoTransform,
  cellRect: CellRect,
): PhotoMeasure {
  const isSideways = transform.rotationDeg % 180 !== 0;
  const rotatedPhotoSize = {
    width: isSideways ? photoSize.height : photoSize.width,
    height: isSideways ? photoSize.width : photoSize.height,
  };
  const canvasPxPerPhotoPxAtZoom1 = (fitMode: FitMode) =>
    getCanvasPxPerPhotoPxAtZoom1(rotatedPhotoSize, cellRect, fitMode);
  const canvasPxPerPhotoPx =
    canvasPxPerPhotoPxAtZoom1(transform.fitMode) * transform.zoomRatio;
  const drawnPhotoSize = {
    width: rotatedPhotoSize.width * canvasPxPerPhotoPx,
    height: rotatedPhotoSize.height * canvasPxPerPhotoPx,
  };
  const coveredSize = getCoveredRect(cellRect, transform.fitMode);
  return {
    canvasPxPerPhotoPx,
    // The absolute difference, so that a Photo smaller than its Cell can still move inside it.
    offsetLimitXCellFraction:
      Math.abs(drawnPhotoSize.width - coveredSize.width) / (2 * cellRect.width),
    offsetLimitYCellFraction:
      Math.abs(drawnPhotoSize.height - coveredSize.height) /
      (2 * cellRect.height),
    isAtLeastCellWidth: drawnPhotoSize.width >= cellRect.width - 1e-6,
    isAtLeastCellHeight: drawnPhotoSize.height >= cellRect.height - 1e-6,
    fillToFitRatio:
      canvasPxPerPhotoPxAtZoom1('fill') / canvasPxPerPhotoPxAtZoom1('fit'),
  };
}

// Only a Photo in Fill reaches into the Bleed. Fit shows the whole Photo, so it stays in the Cell.
function getCoveredRect(cellRect: CellRect, fitMode: FitMode) {
  return fitMode === 'fill' && cellRect.coverRect
    ? cellRect.coverRect
    : cellRect;
}

function getCanvasPxPerPhotoPxAtZoom1(
  rotatedPhotoSize: { width: number; height: number },
  cellRect: CellRect,
  fitMode: FitMode,
): number {
  const coveredSize = getCoveredRect(cellRect, fitMode);
  const widthCanvasPxPerPhotoPx = coveredSize.width / rotatedPhotoSize.width;
  const heightCanvasPxPerPhotoPx = coveredSize.height / rotatedPhotoSize.height;
  return fitMode === 'fit'
    ? Math.min(widthCanvasPxPerPhotoPx, heightCanvasPxPerPhotoPx)
    : Math.max(widthCanvasPxPerPhotoPx, heightCanvasPxPerPhotoPx);
}

/** Returns the same object when the Offset is inside its limit. */
export function clampOffset(
  transform: PhotoTransform,
  measure: PhotoMeasure,
): PhotoTransform {
  const offsetXCellFraction = clampNumber(
    transform.offsetXCellFraction,
    -measure.offsetLimitXCellFraction,
    measure.offsetLimitXCellFraction,
  );
  const offsetYCellFraction = clampNumber(
    transform.offsetYCellFraction,
    -measure.offsetLimitYCellFraction,
    measure.offsetLimitYCellFraction,
  );
  return offsetXCellFraction === transform.offsetXCellFraction &&
    offsetYCellFraction === transform.offsetYCellFraction
    ? transform
    : { ...transform, offsetXCellFraction, offsetYCellFraction };
}

/** Returns the same Sheet object when nothing changed. Skips Photos with no size yet. */
export function clampSheetOffsets(
  sheet: Sheet,
  cellRects: readonly CellRect[],
  photos: PhotoSource,
): Sheet {
  let hasChanged = false;
  const cells = sheet.cells.map((cell, cellIndex) => {
    const cellRect = cellRects[cellIndex];
    const photoSize =
      cell.photoId === null ? null : photos.getPhoto(cell.photoId)?.sizePhotoPx;
    if (!cellRect || !photoSize?.width) return cell;
    const measure = measurePhotoInCell(photoSize, cell, cellRect);
    const clamped = clampOffset(cell, measure);
    if (clamped === cell) return cell;
    hasChanged = true;
    return { ...cell, ...clamped };
  });
  return hasChanged ? { ...sheet, cells } : sheet;
}

// Which way each Align target pushes: 1 is toward the left or the top.
const ALIGN_DIRECTIONS = {
  topLeft: { x: 1, y: 1 },
  top: { x: 0, y: 1 },
  topRight: { x: -1, y: 1 },
  left: { x: 1, y: 0 },
  center: { x: 0, y: 0 },
  right: { x: -1, y: 0 },
  bottomLeft: { x: 1, y: -1 },
  bottom: { x: 0, y: -1 },
  bottomRight: { x: -1, y: -1 },
} as const;

/** Also clamps the axis that the target does not move. */
export function getAlignedTransform(
  transform: PhotoTransform,
  measure: PhotoMeasure,
  target: AlignTarget,
): PhotoTransform {
  const clamped = clampOffset(transform, measure);
  if (target === 'centerHorizontally')
    return { ...clamped, offsetXCellFraction: 0 };
  if (target === 'centerVertically')
    return { ...clamped, offsetYCellFraction: 0 };
  const direction = ALIGN_DIRECTIONS[target];
  // A Photo smaller than its Cell turns the direction around, so that "left" still means left.
  return {
    ...clamped,
    offsetXCellFraction:
      direction.x *
      measure.offsetLimitXCellFraction *
      (measure.isAtLeastCellWidth ? 1 : -1),
    offsetYCellFraction:
      direction.y *
      measure.offsetLimitYCellFraction *
      (measure.isAtLeastCellHeight ? 1 : -1),
  };
}
