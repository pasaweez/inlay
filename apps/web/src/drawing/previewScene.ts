import type {
  Cell,
  Photo,
  PhotoTransform,
  RectCanvasPx,
  Sheet,
} from '../domain/types.ts';
import {
  clampSheetOffsets,
  measurePhotoInCell,
} from '../geometry/photoGeometry.ts';
import type { RunningCellAnimations } from './cellAnimations.ts';
import { adjustPixels } from './adjustPixels.ts';
import {
  addRoundedRect,
  clearPhotoLayer,
  drawPhotoInCell,
  get2dContext,
  getDrawnCellRects,
  getTransformAtRest,
  type DrawnCellRect,
  type DrawnTransform,
} from './drawSheet.ts';
import { easeOutCubic, isMotionReduced } from './motion.ts';
import type { PreviewScene } from './sheetPreview.ts';

export interface PreviewSurface {
  canvas: HTMLCanvasElement;
  photoLayer: HTMLCanvasElement;
  running: RunningCellAnimations;
}

/** One Cell as it is in this animation drawnCell. */
interface DrawnCell {
  /** While the Cell moves, this is between its old and its new place. */
  cellRect: DrawnCellRect;
  opacity: number;
  isMoving: boolean;
}

/**
 * Draws the Preview once. The order of the canvas calls is the old one: state such as
 * lineCap stays on the canvas, so a later stroke depends on an earlier one.
 */
export function drawPreviewScene(
  surface: PreviewSurface,
  scene: PreviewScene,
): { clampedSheet: Sheet; isMoving: boolean } {
  const { canvas, photoLayer } = surface;
  const nowMs = performance.now();
  const context = get2dContext(canvas);
  context.fillStyle = scene.sheetStyle.backgroundColor;
  context.fillRect(0, 0, canvas.width, canvas.height);

  const restingRects = getDrawnCellRects(canvas, scene, null);
  const drawnCells = restingRects.map((cellRect, cellIndex) =>
    getDrawnCell(surface, scene, cellRect, cellIndex, nowMs),
  );
  // A moving Cell clamps to its moving rect, with no Cover Rect. This can change the final Offset.
  const clampedSheet = clampSheetOffsets(
    scene.sheet,
    drawnCells.map((drawnCell) => drawnCell.cellRect),
    scene.photos,
  );

  const layerContext = clearPhotoLayer(photoLayer, canvas);
  let isMoving = drawnCells.some((drawnCell) => drawnCell.isMoving);
  drawnCells.forEach((drawnCell, cellIndex) => {
    const cell = clampedSheet.cells[cellIndex];
    if (!cell) return;
    const photo =
      cell.photoId === null ? undefined : scene.photos.getPhoto(cell.photoId);
    if (!photo || photo.status === 'loading') {
      drawPlaceholder(context, drawnCell.cellRect, photo, nowMs);
      isMoving ||= photo !== undefined;
      return;
    }
    layerContext.globalAlpha = drawnCell.opacity;
    const target = { context: layerContext, surface, scene, nowMs };
    if (drawCellPhoto(target, cell, photo, drawnCell.cellRect, cellIndex))
      isMoving = true;
    layerContext.globalAlpha = 1;
  });
  if (!scene.isShowingOriginal) adjustPixels(layerContext, scene.adjustments);
  context.drawImage(photoLayer, 0, 0);

  if (drawSelection(context, scene, restingRects, nowMs)) isMoving = true;
  return { clampedSheet, isMoving };
}

function getDrawnCell(
  { canvas, running }: PreviewSurface,
  scene: PreviewScene,
  restingRect: DrawnCellRect,
  cellIndex: number,
  nowMs: number,
): DrawnCell {
  const drawnCell = { cellRect: restingRect, opacity: 1, isMoving: false };
  // A Cell that is not in the Sheet is not drawn, so its animation is not read either.
  if (!scene.sheet.cells[cellIndex]) return drawnCell;
  const change = running.getCellChange(scene.sheet.id, cellIndex, nowMs);
  if (!change) return drawnCell;
  const { fromRect, progressRatio } = change;
  if (change.isFade) drawnCell.opacity = progressRatio;
  if (fromRect) {
    const sheetWidthCanvasPx = canvas.width;
    const between = (from: number, to: number) =>
      from * sheetWidthCanvasPx +
      (to - from * sheetWidthCanvasPx) * progressRatio;
    drawnCell.cellRect = {
      x: between(fromRect.x, restingRect.x),
      y: between(fromRect.y, restingRect.y),
      width: between(fromRect.width, restingRect.width),
      height: between(fromRect.height, restingRect.height),
      coverRect: null,
      sheetEdgesTouched: restingRect.sheetEdgesTouched,
      clipRect: null,
      cornerRadiusCanvasPx: restingRect.cornerRadiusCanvasPx,
    };
  }
  drawnCell.isMoving = true;
  return drawnCell;
}

/** A moving light while the Photo loads, or a plus sign in an empty Cell. */
function drawPlaceholder(
  context: CanvasRenderingContext2D,
  cellRect: DrawnCellRect,
  loadingPhoto: Photo | undefined,
  nowMs: number,
) {
  addRoundedRect(context, cellRect, cellRect.cornerRadiusCanvasPx);
  if (loadingPhoto) fillLoadingLight(context, cellRect, nowMs);
  else drawPlusSign(context, cellRect);
}

function fillLoadingLight(
  context: CanvasRenderingContext2D,
  { x, width }: RectCanvasPx,
  nowMs: number,
) {
  const sweepRatio = (nowMs / 900) % 1;
  const gradient = context.createLinearGradient(
    x - width + sweepRatio * width * 3,
    0,
    x + sweepRatio * width * 3,
    0,
  );
  gradient.addColorStop(0, 'rgba(128,128,128,.16)');
  gradient.addColorStop(0.5, 'rgba(128,128,128,.32)');
  gradient.addColorStop(1, 'rgba(128,128,128,.16)');
  context.fillStyle = gradient;
  context.fill();
}

function drawPlusSign(
  context: CanvasRenderingContext2D,
  cellRect: RectCanvasPx,
) {
  context.fillStyle = 'rgba(128,128,128,.14)';
  context.fill();
  const { canvas } = context;
  // Never smaller than 16 CSS pixels on the screen, also on a small canvas.
  const signSizeCanvasPx = Math.max(
    canvas.width * 0.035,
    (16 * canvas.width) / (canvas.clientWidth || canvas.width),
  );
  const centerXCanvasPx = cellRect.x + cellRect.width / 2;
  const centerYCanvasPx = cellRect.y + cellRect.height / 2;
  context.strokeStyle = 'rgba(110,110,110,.85)';
  context.lineWidth = Math.max(1.5, signSizeCanvasPx * 0.12);
  context.lineCap = 'round';
  context.beginPath();
  context.moveTo(centerXCanvasPx - signSizeCanvasPx / 2, centerYCanvasPx);
  context.lineTo(centerXCanvasPx + signSizeCanvasPx / 2, centerYCanvasPx);
  context.moveTo(centerXCanvasPx, centerYCanvasPx - signSizeCanvasPx / 2);
  context.lineTo(centerXCanvasPx, centerYCanvasPx + signSizeCanvasPx / 2);
  context.stroke();
}

interface CellTarget {
  context: CanvasRenderingContext2D;
  surface: PreviewSurface;
  scene: PreviewScene;
  nowMs: number;
}

/** True while the Photo Transform is animated. */
function drawCellPhoto(
  target: CellTarget,
  cell: Cell,
  photo: Photo,
  cellRect: DrawnCellRect,
  cellIndex: number,
): boolean {
  const photoSize = photo.sizePhotoPx;
  if (!photoSize?.width) return false;
  const measure = measurePhotoInCell(photoSize, cell, cellRect);
  const change = target.surface.running.getTransformChange(
    target.scene.sheet.id,
    cellIndex,
    target.nowMs,
  );
  let drawn = getTransformAtRest(cell, measure);
  if (change) {
    const from = change.fromTransform;
    const fromMeasure = measurePhotoInCell(photoSize, from, cellRect);
    drawn = getTransformBetween(
      from,
      fromMeasure.canvasPxPerPhotoPx,
      drawn,
      change.progressRatio,
    );
  }
  const { stretch } = target.scene.gestureOverlay;
  if (stretch?.cellIndex === cellIndex) {
    drawn.offsetXCellFraction += stretch.offsetXCellFraction;
    drawn.offsetYCellFraction += stretch.offsetYCellFraction;
    if (stretch.zoomRatio !== null) {
      const stretched = { ...cell, zoomRatio: stretch.zoomRatio };
      drawn.canvasPxPerPhotoPx = measurePhotoInCell(
        photoSize,
        stretched,
        cellRect,
      ).canvasPxPerPhotoPx;
    }
  }
  const image = target.scene.photos.getImage(photo.id);
  if (image)
    drawPhotoInCell(target.context, { image, photoSize, cellRect, drawn });
  return change !== null;
}

function getTransformBetween(
  from: PhotoTransform,
  fromCanvasPxPerPhotoPx: number,
  to: DrawnTransform,
  progressRatio: number,
): DrawnTransform {
  const between = (start: number, end: number) =>
    start + (end - start) * progressRatio;
  // The short way round: 270 to 0 degrees is a quarter turn forward.
  const turnDeg = (((to.rotationDeg - from.rotationDeg) % 360) + 540) % 360;
  return {
    offsetXCellFraction: between(
      from.offsetXCellFraction,
      to.offsetXCellFraction,
    ),
    offsetYCellFraction: between(
      from.offsetYCellFraction,
      to.offsetYCellFraction,
    ),
    canvasPxPerPhotoPx: between(fromCanvasPxPerPhotoPx, to.canvasPxPerPhotoPx),
    rotationDeg: from.rotationDeg + (turnDeg - 180) * progressRatio,
    flipScaleX: between(from.isFlippedHorizontally ? -1 : 1, to.flipScaleX),
    flipScaleY: between(from.isFlippedVertically ? -1 : 1, to.flipScaleY),
  };
}

/** Outline of the Selected Cell, and the Guides. True while they fade in. */
function drawSelection(
  context: CanvasRenderingContext2D,
  scene: PreviewScene,
  restingRects: readonly DrawnCellRect[],
  nowMs: number,
): boolean {
  if (scene.selectedCellIndex === null) return false;
  const cellRect = restingRects[scene.selectedCellIndex];
  if (!cellRect) return false;
  const isOutlineFading = drawOutline(context, scene, cellRect, nowMs);
  const areGuidesFading = drawGuides(context, scene, cellRect, nowMs);
  return isOutlineFading || areGuidesFading;
}

function getFadeRatio(sinceMs: number, nowMs: number, durationMs: number) {
  return isMotionReduced() ? 1 : easeOutCubic((nowMs - sinceMs) / durationMs);
}

function drawOutline(
  context: CanvasRenderingContext2D,
  scene: PreviewScene,
  cellRect: DrawnCellRect,
  nowMs: number,
): boolean {
  const sheetWidthCanvasPx = context.canvas.width;
  const opacity = getFadeRatio(scene.selectedAtMs, nowMs, 160);
  context.save();
  context.globalAlpha = opacity;
  if (scene.isSwapMode)
    context.setLineDash([
      sheetWidthCanvasPx * 0.02,
      sheetWidthCanvasPx * 0.012,
    ]);
  addRoundedRect(context, cellRect, cellRect.cornerRadiusCanvasPx);
  context.lineWidth = sheetWidthCanvasPx * 0.009;
  context.strokeStyle = 'rgba(0,0,0,.35)';
  context.stroke();
  context.lineWidth = sheetWidthCanvasPx * 0.0045;
  context.strokeStyle = '#fff';
  context.stroke();
  context.restore();
  return opacity < 1;
}

function drawGuides(
  context: CanvasRenderingContext2D,
  scene: PreviewScene,
  cellRect: DrawnCellRect,
  nowMs: number,
): boolean {
  const { snapGuides, snapGuidesShownAtMs } = scene.gestureOverlay;
  if (!snapGuides.length) return false;
  const sheetWidthCanvasPx = context.canvas.width;
  const opacity = getFadeRatio(snapGuidesShownAtMs, nowMs, 120);
  context.save();
  context.globalAlpha = opacity;
  context.setLineDash([sheetWidthCanvasPx * 0.014, sheetWidthCanvasPx * 0.01]);
  context.strokeStyle = '#ff6a3d';
  context.lineWidth = Math.max(1.5, sheetWidthCanvasPx * 0.003);
  for (const { axis, positionCanvasPx } of snapGuides) {
    context.beginPath();
    if (axis === 'x') {
      context.moveTo(positionCanvasPx, cellRect.y);
      context.lineTo(positionCanvasPx, cellRect.y + cellRect.height);
    } else {
      context.moveTo(cellRect.x, positionCanvasPx);
      context.lineTo(cellRect.x + cellRect.width, positionCanvasPx);
    }
    context.stroke();
  }
  context.restore();
  return opacity < 1;
}
