import {
  clampSheetOffsets,
  measurePhotoInCell,
  type PhotoMeasure,
} from '../geometry/photoGeometry.ts';
import { getCellRects, type CellRect } from '../geometry/sheetGeometry.ts';
import type {
  Adjustments,
  Cell,
  EdgeAllowance,
  PhotoSource,
  RectCanvasPx,
  Sheet,
  SheetStyle,
  SizePhotoPx,
} from '../domain/types.ts';
import { adjustPixels } from './adjustPixels.ts';

export interface SheetDrawInput {
  sheet: Sheet;
  sheetStyle: SheetStyle;
  adjustments: Adjustments;
  edgeAllowance: EdgeAllowance;
  photos: PhotoSource;
}
/** A Cell rect as it is drawn on one canvas. */
export interface DrawnCellRect extends CellRect {
  /** Where the Photo can show, when that is more than the Cell: up to the canvas edge in the Bleed. */
  clipRect: RectCanvasPx | null;
  cornerRadiusCanvasPx: number;
}

/** How a Photo is drawn right now. During an animation it is between two Photo Transforms. */
export interface DrawnTransform {
  offsetXCellFraction: number;
  offsetYCellFraction: number;
  canvasPxPerPhotoPx: number;
  rotationDeg: number;
  /** From -1 to 1. Between them while a flip is animated. */
  flipScaleX: number;
  flipScaleY: number;
}

/** Draws a finished Sheet: thumbnail or export. Returns the Sheet with the Offsets it drew. */
export function drawSheet(
  canvas: HTMLCanvasElement,
  input: SheetDrawInput,
  printArea: RectCanvasPx | null,
): Sheet {
  const context = get2dContext(canvas);
  context.fillStyle = input.sheetStyle.backgroundColor;
  context.fillRect(0, 0, canvas.width, canvas.height);

  const cellRects = getDrawnCellRects(canvas, input, printArea);
  const sheet = clampSheetOffsets(input.sheet, cellRects, input.photos);
  const photoLayer = document.createElement('canvas');
  const layerContext = clearPhotoLayer(photoLayer, canvas);
  cellRects.forEach((cellRect, cellIndex) => {
    const cell = sheet.cells[cellIndex];
    if (cell) drawCell(layerContext, cell, cellRect, input);
  });
  adjustPixels(layerContext, input.adjustments);
  context.drawImage(photoLayer, 0, 0);
  return sheet;
}

export function get2dContext(
  canvas: HTMLCanvasElement,
  options?: CanvasRenderingContext2DSettings,
): CanvasRenderingContext2D {
  const context = canvas.getContext('2d', options);
  if (!context) throw new Error('The browser gives no 2D canvas context');
  return context;
}

/** Photos have their own layer, so that the Adjustments do not change the Background. */
export function clearPhotoLayer(
  photoLayer: HTMLCanvasElement,
  size: { width: number; height: number },
): CanvasRenderingContext2D {
  photoLayer.width = size.width;
  photoLayer.height = size.height;
  // The Adjustments read the pixels of this canvas back in each draw.
  const context = get2dContext(photoLayer, { willReadFrequently: true });
  context.clearRect(0, 0, size.width, size.height);
  return context;
}

export function getDrawnCellRects(
  canvas: HTMLCanvasElement,
  input: SheetDrawInput,
  printArea: RectCanvasPx | null,
): DrawnCellRect[] {
  const { sheet, sheetStyle, edgeAllowance } = input;
  const area = printArea ?? canvas;
  const cornerRadiusCanvasPx =
    (sheetStyle.cornerRadiusPercent / 100) * area.width;
  return getCellRects(area, sheet.layoutId, sheetStyle, edgeAllowance).map(
    (cellRect) => {
      const drawn = { ...cellRect, cornerRadiusCanvasPx, clipRect: null };
      return printArea ? moveIntoPrintArea(drawn, printArea, canvas) : drawn;
    },
  );
}

// A Cell on a sheet edge lets its Photo and Background run on to the canvas edge, where the printer cuts.
function moveIntoPrintArea(
  cellRect: DrawnCellRect,
  printArea: RectCanvasPx,
  canvas: HTMLCanvasElement,
): DrawnCellRect {
  const { coverRect, sheetEdgesTouched: touched } = cellRect;
  const x = cellRect.x + printArea.x;
  const y = cellRect.y + printArea.y;
  const moved: DrawnCellRect = {
    ...cellRect,
    x,
    y,
    coverRect: coverRect && {
      ...coverRect,
      x: coverRect.x + printArea.x,
      y: coverRect.y + printArea.y,
    },
  };
  if (!Object.values(touched).includes(true)) return moved;
  const left = touched.left ? 0 : x;
  const right = touched.right ? canvas.width : x + cellRect.width;
  const top = touched.top ? 0 : y;
  const bottom = touched.bottom ? canvas.height : y + cellRect.height;
  return {
    ...moved,
    clipRect: { x: left, y: top, width: right - left, height: bottom - top },
  };
}

function drawCell(
  context: CanvasRenderingContext2D,
  cell: Cell,
  cellRect: DrawnCellRect,
  input: SheetDrawInput,
) {
  if (cell.photoId === null) return;
  const photoSize = input.photos.getPhoto(cell.photoId)?.sizePhotoPx;
  if (!photoSize?.width) return;
  const image = input.photos.getImage(cell.photoId);
  if (!image) return;
  const measure = measurePhotoInCell(photoSize, cell, cellRect);
  const drawn = getTransformAtRest(cell, measure);
  drawPhotoInCell(context, { image, photoSize, cellRect, drawn });
}

export function getTransformAtRest(
  cell: Cell,
  measure: PhotoMeasure,
): DrawnTransform {
  return {
    offsetXCellFraction: cell.offsetXCellFraction,
    offsetYCellFraction: cell.offsetYCellFraction,
    canvasPxPerPhotoPx: measure.canvasPxPerPhotoPx,
    rotationDeg: cell.rotationDeg,
    flipScaleX: cell.isFlippedHorizontally ? -1 : 1,
    flipScaleY: cell.isFlippedVertically ? -1 : 1,
  };
}

export function drawPhotoInCell(
  context: CanvasRenderingContext2D,
  photo: {
    image: CanvasImageSource;
    photoSize: SizePhotoPx;
    cellRect: DrawnCellRect;
    drawn: DrawnTransform;
  },
): void {
  const { image, photoSize, cellRect, drawn } = photo;
  const center = {
    x:
      cellRect.x +
      cellRect.width / 2 +
      drawn.offsetXCellFraction * cellRect.width,
    y:
      cellRect.y +
      cellRect.height / 2 +
      drawn.offsetYCellFraction * cellRect.height,
  };
  const visibleRect = getVisibleRect(photoSize, drawn, center, cellRect);
  if (!visibleRect) return;

  context.save();
  addRoundedRect(context, visibleRect, cellRect.cornerRadiusCanvasPx);
  context.clip();
  context.translate(center.x, center.y);
  context.rotate((drawn.rotationDeg * Math.PI) / 180);
  // After rotate(), so the flip turns with the Photo. The old app does this too.
  context.scale(drawn.flipScaleX, drawn.flipScaleY);
  context.imageSmoothingQuality = 'high';
  const { canvasPxPerPhotoPx } = drawn;
  context.drawImage(
    image,
    (-photoSize.width * canvasPxPerPhotoPx) / 2,
    (-photoSize.height * canvasPxPerPhotoPx) / 2,
    photoSize.width * canvasPxPerPhotoPx,
    photoSize.height * canvasPxPerPhotoPx,
  );
  context.restore();
}

/** The part of the Cell that the Photo covers, so that round corners are on the Photo in Fit. */
function getVisibleRect(
  photoSize: SizePhotoPx,
  drawn: DrawnTransform,
  center: { x: number; y: number },
  cellRect: DrawnCellRect,
): RectCanvasPx | null {
  const drawableRect = cellRect.clipRect ?? cellRect;
  const angleRad = (drawn.rotationDeg * Math.PI) / 180;
  const cosine = Math.abs(Math.cos(angleRad));
  const sine = Math.abs(Math.sin(angleRad));
  const widthCanvasPx = photoSize.width * drawn.canvasPxPerPhotoPx;
  const heightCanvasPx = photoSize.height * drawn.canvasPxPerPhotoPx;
  const turnedWidthCanvasPx = widthCanvasPx * cosine + heightCanvasPx * sine;
  const turnedHeightCanvasPx = widthCanvasPx * sine + heightCanvasPx * cosine;
  const [left, right] = getOverlap(
    center.x - turnedWidthCanvasPx / 2,
    center.x + turnedWidthCanvasPx / 2,
    drawableRect.x,
    drawableRect.x + drawableRect.width,
  );
  const [top, bottom] = getOverlap(
    center.y - turnedHeightCanvasPx / 2,
    center.y + turnedHeightCanvasPx / 2,
    drawableRect.y,
    drawableRect.y + drawableRect.height,
  );
  if (right <= left || bottom <= top) return null;
  // The drawable rect itself, because (x + width) - x can differ from width in the last bit.
  const isWholeDrawableRect =
    left === drawableRect.x &&
    right === drawableRect.x + drawableRect.width &&
    top === drawableRect.y &&
    bottom === drawableRect.y + drawableRect.height;
  return isWholeDrawableRect
    ? drawableRect
    : { x: left, y: top, width: right - left, height: bottom - top };
}

// A Photo that just reaches an edge, within rounding, ends exactly on it.
function getOverlap(
  start: number,
  end: number,
  edgeStart: number,
  edgeEnd: number,
): [number, number] {
  return start <= edgeStart + 1e-6 && end >= edgeEnd - 1e-6
    ? [edgeStart, edgeEnd]
    : [Math.max(edgeStart, start), Math.min(edgeEnd, end)];
}

export function addRoundedRect(
  context: CanvasRenderingContext2D,
  rect: RectCanvasPx,
  cornerRadiusCanvasPx: number,
): void {
  const { x, y, width, height } = rect;
  const fittingRadiusCanvasPx = Math.max(
    0,
    Math.min(cornerRadiusCanvasPx, width / 2, height / 2),
  );
  context.beginPath();
  context.moveTo(x + fittingRadiusCanvasPx, y);
  context.arcTo(x + width, y, x + width, y + height, fittingRadiusCanvasPx);
  context.arcTo(x + width, y + height, x, y + height, fittingRadiusCanvasPx);
  context.arcTo(x, y + height, x, y, fittingRadiusCanvasPx);
  context.arcTo(x, y, x + width, y, fittingRadiusCanvasPx);
  context.closePath();
}
