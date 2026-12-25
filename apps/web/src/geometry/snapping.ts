import { clampNumber } from '../domain/numbers.ts';
import type { PointCanvasPx } from '../domain/types.ts';
import type { CellRect } from './sheetGeometry.ts';
import type { PhotoMeasure } from './photoGeometry.ts';

export interface SnapGuide {
  axis: 'x' | 'y';
  positionCanvasPx: number;
}
export interface OffsetSnap {
  offsetXCellFraction: number;
  offsetYCellFraction: number;
  guides: readonly SnapGuide[];
}
export function snapOffset(input: {
  rawOffsetXCellFraction: number;
  rawOffsetYCellFraction: number;
  measure: PhotoMeasure;
  cellRect: CellRect;
  snapDistanceCanvasPx: number;
}): OffsetSnap {
  const { measure, cellRect, snapDistanceCanvasPx } = input;
  const x = snapAxis({
    rawCellFraction: input.rawOffsetXCellFraction,
    limitCellFraction: measure.offsetLimitXCellFraction,
    isAtLeastCellSize: measure.isAtLeastCellWidth,
    cellStartCanvasPx: cellRect.x,
    cellSizeCanvasPx: cellRect.width,
    snapDistanceCanvasPx,
  });
  const y = snapAxis({
    rawCellFraction: input.rawOffsetYCellFraction,
    limitCellFraction: measure.offsetLimitYCellFraction,
    isAtLeastCellSize: measure.isAtLeastCellHeight,
    cellStartCanvasPx: cellRect.y,
    cellSizeCanvasPx: cellRect.height,
    snapDistanceCanvasPx,
  });
  const guides: SnapGuide[] = [];
  if (x.guideCanvasPx !== null)
    guides.push({ axis: 'x', positionCanvasPx: x.guideCanvasPx });
  if (y.guideCanvasPx !== null)
    guides.push({ axis: 'y', positionCanvasPx: y.guideCanvasPx });
  return {
    offsetXCellFraction: x.offsetCellFraction,
    offsetYCellFraction: y.offsetCellFraction,
    guides,
  };
}

interface SnapAxis {
  rawCellFraction: number;
  limitCellFraction: number;
  isAtLeastCellSize: boolean;
  cellStartCanvasPx: number;
  cellSizeCanvasPx: number;
  snapDistanceCanvasPx: number;
}

// Of two targets at the same distance, the first one in this list wins.
function getSnapTargets(axis: SnapAxis) {
  const { limitCellFraction, cellStartCanvasPx, cellSizeCanvasPx } = axis;
  const targets = [
    {
      offsetCellFraction: 0,
      guideCanvasPx: cellStartCanvasPx + cellSizeCanvasPx / 2,
    },
  ];
  if (limitCellFraction <= 1e-4) return targets;
  // At the limit, the Guide is on the Cell edge that the Photo edge meets.
  const cellEndCanvasPx = cellStartCanvasPx + cellSizeCanvasPx;
  targets.push(
    {
      offsetCellFraction: limitCellFraction,
      guideCanvasPx: axis.isAtLeastCellSize
        ? cellStartCanvasPx
        : cellEndCanvasPx,
    },
    {
      offsetCellFraction: -limitCellFraction,
      guideCanvasPx: axis.isAtLeastCellSize
        ? cellEndCanvasPx
        : cellStartCanvasPx,
    },
  );
  if (1 / 6 < limitCellFraction)
    targets.push(
      {
        offsetCellFraction: 1 / 6,
        guideCanvasPx: cellStartCanvasPx + (cellSizeCanvasPx * 2) / 3,
      },
      {
        offsetCellFraction: -1 / 6,
        guideCanvasPx: cellStartCanvasPx + cellSizeCanvasPx / 3,
      },
    );
  return targets;
}

function snapAxis(axis: SnapAxis): {
  offsetCellFraction: number;
  guideCanvasPx: number | null;
} {
  const raw = axis.rawCellFraction;
  const reachCellFraction = axis.snapDistanceCanvasPx / axis.cellSizeCanvasPx;
  let nearest: ReturnType<typeof getSnapTargets>[number] | null = null;
  let nearestDistance = reachCellFraction;
  for (const target of getSnapTargets(axis)) {
    const distance = Math.abs(raw - target.offsetCellFraction);
    if (distance > reachCellFraction) continue;
    if (nearest && distance >= nearestDistance) continue;
    nearest = target;
    nearestDistance = distance;
  }
  if (nearest) return nearest;
  return {
    offsetCellFraction: clampNumber(
      raw,
      -axis.limitCellFraction,
      axis.limitCellFraction,
    ),
    guideCanvasPx: null,
  };
}

export function snapZoom(zoomRatio: number): number {
  if (Math.abs(zoomRatio - 1) < 0.04) return 1;
  return Math.abs(zoomRatio - 2) < 0.06 ? 2 : zoomRatio;
}

/** Gives the Stretch for "raw Offset minus shown Offset". This is not 0 inside a Snap either. */
export function getOffsetStretchCellFraction(
  rawMinusShownCellFraction: number,
): number {
  const distance = rawMinusShownCellFraction;
  // The resistance: the Stretch grows ever slower and stays under half a Cell.
  return distance
    ? Math.sign(distance) * (1 - 1 / (Math.abs(distance) * 0.55 + 1)) * 0.5
    : 0;
}

/** Only for a raw Zoom below 1. A raw Zoom above 6 has no Stretch. */
export function getStretchedZoomRatio(rawZoomRatio: number): number {
  return 1 - (1 - 1 / ((1 - rawZoomRatio) * 1.6 + 1)) * 0.35;
}

export function getDistanceCanvasPx(
  a: PointCanvasPx,
  b: PointCanvasPx,
): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
