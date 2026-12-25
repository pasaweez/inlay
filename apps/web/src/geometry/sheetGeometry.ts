import { getLayout } from '../domain/catalog.ts';
import { getHeightToWidthRatio, getPaperSize } from '../domain/paper.ts';
import type {
  EdgeAllowance,
  LayoutId,
  PointCanvasPx,
  RectLayoutFraction,
  RectCanvasPx,
  SheetStyle,
  Sides,
  SizeCanvasPx,
} from '../domain/types.ts';

export interface CellRect extends RectCanvasPx {
  /** Set only for Borderless Print, when the Cell touches the sheet edge. */
  coverRect: RectCanvasPx | null;
  sheetEdgesTouched: Sides<boolean>;
}

export function getCellRects(
  canvasSize: SizeCanvasPx,
  layoutId: LayoutId,
  sheetStyle: SheetStyle,
  edgeAllowance: EdgeAllowance,
): readonly CellRect[] {
  const bleed = getBleedSheetWidthFraction(sheetStyle, edgeAllowance);
  return getRectsInsideMargin(canvasSize, layoutId, sheetStyle).map((rect) => {
    const sheetEdgesTouched = getSheetEdgesTouched(rect, canvasSize);
    const coverRect =
      bleed && getCoverRect(rect, sheetEdgesTouched, bleed, canvasSize.width);
    return { ...rect, coverRect, sheetEdgesTouched };
  });
}

// The order of the operations is the old one, so that the floating point results are equal.
function getRectsInsideMargin(
  canvasSize: SizeCanvasPx,
  layoutId: LayoutId,
  sheetStyle: SheetStyle,
): RectCanvasPx[] {
  const margin = sheetStyle.marginPercent;
  // Top and bottom also count in percent of the width, so equal numbers give equal bands.
  const canvasPxPerSheetPercent = canvasSize.width / 100;
  const spacingCanvasPx = sheetStyle.spacingPercent * canvasPxPerSheetPercent;
  // Half a Spacing larger on each side, because each Cell gives half a Spacing back.
  const layoutArea = {
    x: margin.left * canvasPxPerSheetPercent - spacingCanvasPx / 2,
    y: margin.top * canvasPxPerSheetPercent - spacingCanvasPx / 2,
    width:
      canvasSize.width -
      (margin.left + margin.right) * canvasPxPerSheetPercent +
      spacingCanvasPx,
    height:
      canvasSize.height -
      (margin.top + margin.bottom) * canvasPxPerSheetPercent +
      spacingCanvasPx,
  };
  return getLayout(layoutId).cellRectsLayoutFraction.map(
    (fraction: RectLayoutFraction) => ({
      x: layoutArea.x + fraction.x * layoutArea.width + spacingCanvasPx / 2,
      y: layoutArea.y + fraction.y * layoutArea.height + spacingCanvasPx / 2,
      width: Math.max(1, fraction.width * layoutArea.width - spacingCanvasPx),
      height: Math.max(
        1,
        fraction.height * layoutArea.height - spacingCanvasPx,
      ),
    }),
  );
}

function getSheetEdgesTouched(
  rect: RectCanvasPx,
  canvasSize: SizeCanvasPx,
): Sides<boolean> {
  // Floating point sums can miss the edge by a very small amount.
  const toleranceCanvasPx = canvasSize.width * 1e-4;
  return {
    left: rect.x <= toleranceCanvasPx,
    right: rect.x + rect.width >= canvasSize.width - toleranceCanvasPx,
    top: rect.y <= toleranceCanvasPx,
    bottom: rect.y + rect.height >= canvasSize.height - toleranceCanvasPx,
  };
}

// Grows both opposite sides by the same amount, also when only one touches, so the Photo stays centered.
function getCoverRect(
  rect: RectCanvasPx,
  touched: Sides<boolean>,
  bleedSheetWidthFraction: Sides<number>,
  sheetWidthCanvasPx: number,
): RectCanvasPx | null {
  const bleed = bleedSheetWidthFraction;
  const extraXCanvasPx =
    Math.max(touched.left ? bleed.left : 0, touched.right ? bleed.right : 0) *
    sheetWidthCanvasPx;
  const extraYCanvasPx =
    Math.max(touched.top ? bleed.top : 0, touched.bottom ? bleed.bottom : 0) *
    sheetWidthCanvasPx;
  if (!extraXCanvasPx && !extraYCanvasPx) return null;
  return {
    x: rect.x - extraXCanvasPx,
    y: rect.y - extraYCanvasPx,
    width: rect.width + 2 * extraXCanvasPx,
    height: rect.height + 2 * extraYCanvasPx,
  };
}

// Always measured on a sheet 1000 wide, so that the Preview, thumbnails, and Export grow the same part.
function getBleedSheetWidthFraction(
  sheetStyle: SheetStyle,
  edgeAllowance: EdgeAllowance,
): Sides<number> | null {
  const sheetSize = {
    width: 1000,
    height: 1000 * getHeightToWidthRatio(sheetStyle),
  };
  const printArea = getPrintArea(sheetSize, sheetStyle, edgeAllowance);
  if (!printArea) return null;
  const { x, y, width, height } = printArea;
  return {
    left: x / width,
    right: (sheetSize.width - x - width) / width,
    top: y / width,
    bottom: (sheetSize.height - y - height) / width,
  };
}

/**
 * null when the Sheet does not print borderless.
 *
 * Printers enlarge borderless prints a little and cut the rest. So the Export shrinks
 * the Sheet into the part that stays on the paper, and fills the cut edge with extra
 * Photo or Background.
 */
export function getPrintArea(
  canvasSize: SizeCanvasPx,
  sheetStyle: SheetStyle,
  edgeAllowance: EdgeAllowance,
): RectCanvasPx | null {
  if (!sheetStyle.isBorderlessPrint || sheetStyle.paperSizeId !== '4x6in')
    return null;
  const paper = getPaperSize('4x6in');
  const { isLandscape } = sheetStyle;
  const canvasPxPerMm =
    canvasSize.width /
    (isLandscape ? paper.portraitHeightMm : paper.portraitWidthMm);
  const cutMm = isLandscape
    ? getEitherWayCutMm(edgeAllowance.sidesMm)
    : edgeAllowance.sidesMm;
  const freeWidthCanvasPx =
    canvasSize.width - (cutMm.left + cutMm.right) * canvasPxPerMm;
  const freeHeightCanvasPx =
    canvasSize.height - (cutMm.top + cutMm.bottom) * canvasPxPerMm;
  const printAreaRatio = Math.min(
    freeWidthCanvasPx / canvasSize.width,
    freeHeightCanvasPx / canvasSize.height,
  );
  const width = canvasSize.width * printAreaRatio;
  const height = canvasSize.height * printAreaRatio;
  return {
    x: cutMm.left * canvasPxPerMm + (freeWidthCanvasPx - width) / 2,
    y: cutMm.top * canvasPxPerMm + (freeHeightCanvasPx - height) / 2,
    width,
    height,
  };
}

// In Landscape we do not know which way the user turns the paper, so each pair takes the larger value.
function getEitherWayCutMm(sidesMm: Sides<number>): Sides<number> {
  const shortSideCutMm = Math.max(sidesMm.top, sidesMm.bottom);
  const longSideCutMm = Math.max(sidesMm.left, sidesMm.right);
  return {
    left: shortSideCutMm,
    right: shortSideCutMm,
    top: longSideCutMm,
    bottom: longSideCutMm,
  };
}

export function getCellIndexAtPoint(
  cellRects: readonly CellRect[],
  point: PointCanvasPx,
): number | null {
  const cellIndex = cellRects.findIndex(
    (rect) =>
      point.x >= rect.x &&
      point.x <= rect.x + rect.width &&
      point.y >= rect.y &&
      point.y <= rect.y + rect.height,
  );
  return cellIndex < 0 ? null : cellIndex;
}
