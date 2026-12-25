import { describe, expect, it } from 'vitest';
import {
  createRandom,
  EDGE_ALLOWANCES,
  edgeStorage,
  everyStyle,
  getCanvasSize,
  LAYOUT_IDS,
  loadOldGeometry,
  setOldProject,
} from './cases.testing.ts';
import type { OldRect } from './oldDrawing.testing.ts';
import { OLD_APP_SOURCE } from './oldSource.testing.ts';
import {
  getCellIndexAtPoint,
  getCellRects,
  getPrintArea,
  type CellRect,
} from './sheetGeometry.ts';

const WIDTHS = [68, 160, 333, 812, 1000, 1200, 2400];

function toNewRect(rect: { x: number; y: number; w: number; h: number }) {
  return { x: rect.x, y: rect.y, width: rect.w, height: rect.h };
}

function expectSameRects(rects: readonly CellRect[], oldRects: OldRect[]) {
  expect(rects).toHaveLength(oldRects.length);
  rects.forEach(({ coverRect, sheetEdgesTouched, ...rect }, i) => {
    const oldRect = oldRects[i];
    expect(rect).toStrictEqual(toNewRect(oldRect));
    expect(coverRect).toStrictEqual(oldRect.cv ? toNewRect(oldRect.cv) : null);
    if (oldRect.edge) {
      const { l, r, t, b } = oldRect.edge;
      expect(sheetEdgesTouched).toStrictEqual({
        left: l,
        right: r,
        top: t,
        bottom: b,
      });
    }
  });
}

describe.each(EDGE_ALLOWANCES)('against the old app, edges %o', (allowance) => {
  const old = loadOldGeometry(OLD_APP_SOURCE, {
    localStorage: edgeStorage(allowance),
  });

  it('gives the same Cell rects and Print Area', () => {
    for (const style of everyStyle()) {
      setOldProject(old, style);
      for (const width of WIDTHS) {
        const size = getCanvasSize(style, width);
        const printArea = getPrintArea(size, style, allowance);
        const oldArea = old.printFrame(
          size.width,
          size.height,
          // The old default argument reads localStorage.
          undefined,
        );
        expect(printArea).toStrictEqual(oldArea && toNewRect(oldArea));
        for (const layoutId of LAYOUT_IDS) {
          const sheet = { id: 's', layoutId, cells: [] };
          // The second size is the unrounded Print Area that the Export uses.
          for (const area of printArea ? [size, printArea] : [size])
            expectSameRects(
              getCellRects(area, layoutId, style, allowance),
              old.cellRects(area.width, area.height, sheet),
            );
        }
      }
    }
  }, 60_000);
});

describe('getCellIndexAtPoint', () => {
  it('finds the same Cell as the old app, edges included', () => {
    const [style] = everyStyle();
    const canvasSize = { width: 1000, height: 1500 };
    const old = loadOldGeometry(OLD_APP_SOURCE, { previewCanvas: canvasSize });
    const random = createRandom(7);
    for (const layoutId of LAYOUT_IDS) {
      setOldProject(old, style, [{ id: 's', layoutId, cells: [] }]);
      const rects = getCellRects(
        canvasSize,
        layoutId,
        style,
        EDGE_ALLOWANCES[0],
      );
      const corners = rects.flatMap(({ x, y, width, height }) => [
        { x, y },
        { x: x + width, y: y + height },
      ]);
      const points = Array.from({ length: 100 }, () => ({
        x: random() * canvasSize.width,
        y: random() * canvasSize.height,
      }));
      for (const point of [{ x: 0, y: 0 }, ...corners, ...points])
        expect(getCellIndexAtPoint(rects, point) ?? -1).toBe(old.hit(point));
    }
  });
});
