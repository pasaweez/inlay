import { describe, expect, it } from 'vitest';
import { createRandom, loadOldGeometry } from './cases.testing.ts';
import { OLD_APP_SOURCE } from './oldSource.testing.ts';
import type { PhotoMeasure } from './photoGeometry.ts';
import {
  getDistanceCanvasPx,
  getOffsetStretchCellFraction,
  getStretchedZoomRatio,
  snapOffset,
  snapZoom,
} from './snapping.ts';

const old = loadOldGeometry(OLD_APP_SOURCE);
const random = createRandom(3);
const pick = <T>(values: readonly T[]) =>
  values[Math.floor(random() * values.length)];

/** Raw Offsets near the targets, where the choice between them matters. */
function randomSnapCase() {
  const cellRect = {
    x: random() * 500,
    y: random() * 500,
    width: 20 + random() * 500,
    height: 20 + random() * 500,
    coverRect: null,
    sheetEdgesTouched: {
      top: false,
      right: false,
      bottom: false,
      left: false,
    },
  };
  const limit = () => pick([0, 1e-5, 0.01, 1 / 6, 0.1667, random() * 2]);
  const measure = {
    offsetLimitXCellFraction: limit(),
    offsetLimitYCellFraction: limit(),
    isAtLeastCellWidth: random() < 0.5,
    isAtLeastCellHeight: random() < 0.5,
  } as PhotoMeasure;
  // Near the targets, where the choice between them matters.
  const raw = (m: number) =>
    pick([0, m, -m, 1 / 6, -1 / 6, m / 2, 2 * m, random() * 2 - 1]) +
    pick([0, (random() - 0.5) * 0.1]);
  const rawX = raw(measure.offsetLimitXCellFraction);
  const rawY = raw(measure.offsetLimitYCellFraction);
  const distance = pick([6, 14.3, random() * 60]);
  return { cellRect, measure, rawX, rawY, distance };
}

function snapWithOldApp(input: ReturnType<typeof randomSnapCase>) {
  const { cellRect, measure, rawX, rawY, distance } = input;
  const guides: { a: string; p: number }[] = [];
  const offsetXCellFraction = old.snapAxis(
    rawX,
    measure.offsetLimitXCellFraction,
    distance / cellRect.width,
    cellRect.x,
    cellRect.width,
    'x',
    guides,
    measure.isAtLeastCellWidth,
  );
  const offsetYCellFraction = old.snapAxis(
    rawY,
    measure.offsetLimitYCellFraction,
    distance / cellRect.height,
    cellRect.y,
    cellRect.height,
    'y',
    guides,
    measure.isAtLeastCellHeight,
  );
  return {
    offsetXCellFraction,
    offsetYCellFraction,
    guides: guides.map(({ a, p }) => ({ axis: a, positionCanvasPx: p })),
  };
}

describe('snapping against the old app', () => {
  it('snaps an Offset to the same place, with the same Guides', () => {
    for (let run = 0; run < 50_000; run++) {
      const input = randomSnapCase();
      const { cellRect, measure, rawX, rawY, distance } = input;
      expect(
        snapOffset({
          rawOffsetXCellFraction: rawX,
          rawOffsetYCellFraction: rawY,
          measure,
          cellRect,
          snapDistanceCanvasPx: distance,
        }),
      ).toStrictEqual(snapWithOldApp(input));
    }
  }, 60_000);

  it('snaps Zoom like the old app', () => {
    for (let zoom = 0.5; zoom < 6.5; zoom += 0.0005)
      expect(snapZoom(zoom)).toBe(old.snapZoom(zoom));
  }, 60_000);

  it('stretches with the old formulas', () => {
    for (let d = -3; d <= 3; d += 0.001)
      expect(getOffsetStretchCellFraction(d)).toBe(old.rb(d, 0));
    expect(getOffsetStretchCellFraction(0)).toBe(old.rb(0, 0));
    for (let raw = 0; raw < 1; raw += 0.001)
      expect(getStretchedZoomRatio(raw)).toBe(old.stretchZoom(raw));
  }, 60_000);

  it('measures the distance of two pointers', () => {
    expect(getDistanceCanvasPx({ x: 1, y: 2 }, { x: 4, y: 6 })).toBe(5);
  });
});
