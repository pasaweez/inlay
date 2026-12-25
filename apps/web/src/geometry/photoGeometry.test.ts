import { describe, expect, it } from 'vitest';
import type { Photo, PhotoSource, Sheet } from '../domain/types.ts';
import {
  createRandom,
  EDGE_ALLOWANCES,
  edgeStorage,
  everyStyle,
  getCanvasSize,
  LAYOUT_IDS,
  loadOldGeometry,
  randomCell,
  setOldProject,
} from './cases.testing.ts';
import { toOldCell } from './oldDrawing.testing.ts';
import { OLD_APP_SOURCE } from './oldSource.testing.ts';
import {
  clampSheetOffsets,
  getAlignedTransform,
  measurePhotoInCell,
  type AlignTarget,
} from './photoGeometry.ts';
import { getCellRects } from './sheetGeometry.ts';

const PHOTO_SIZES = [
  { width: 3000, height: 2000 },
  { width: 1999, height: 3000 },
  { width: 1000, height: 1000 },
  { width: 37, height: 1200 },
];
const photos: PhotoSource = {
  getPhoto: (id) => ({ sizePhotoPx: PHOTO_SIZES[Number(id)] ?? null }) as Photo,
  getImage: () => null,
};

const allowance = EDGE_ALLOWANCES[2];
const old = loadOldGeometry(OLD_APP_SOURCE, {
  localStorage: edgeStorage(allowance),
});
for (const [i, { width, height }] of PHOTO_SIZES.entries())
  old.images.set(String(i), { w: width, h: height, status: 'ready' });

// The old button ids in AL, and the new names.
const TARGET_BY_OLD_ID: Record<string, AlignTarget> = {
  tl: 'topLeft',
  t: 'top',
  tr: 'topRight',
  l: 'left',
  c: 'center',
  r: 'right',
  bl: 'bottomLeft',
  b: 'bottom',
  br: 'bottomRight',
};

function* everyCase() {
  const random = createRandom(11);
  for (const style of everyStyle())
    for (const layoutId of LAYOUT_IDS) {
      setOldProject(old, style);
      const size = getCanvasSize(style, random() < 0.5 ? 68 : 1000);
      const rects = getCellRects(size, layoutId, style, allowance);
      const oldRects = old.cellRects(size.width, size.height, {
        id: 's',
        layoutId,
        cells: [],
      });
      const cells = rects.map(() => {
        const photo = Math.floor(random() * 6);
        // 4 is a Photo that still loads, 5 is an empty Cell.
        return randomCell(random, photo === 5 ? null : String(photo));
      });
      const sheet: Sheet = { id: 's', layoutId, cells };
      yield { sheet, rects, oldRects };
    }
}

describe('measure and clamp against the old app', () => {
  it('gives the same measure and the same clamped Offsets', () => {
    for (const { sheet, rects, oldRects } of everyCase()) {
      Object.freeze(sheet.cells);
      sheet.cells.forEach(Object.freeze);
      const clamped = clampSheetOffsets(sheet, rects, photos);
      let hasChanged = false;
      sheet.cells.forEach((cell, i) => {
        const oldCell = toOldCell(cell);
        const oldMeasure = old.geo(oldCell, oldRects[i]);
        expect(toOldCell(clamped.cells[i])).toEqual(oldCell);
        hasChanged ||= clamped.cells[i] !== cell;
        const size =
          cell.photoId === null
            ? null
            : photos.getPhoto(cell.photoId)?.sizePhotoPx;
        expect(Boolean(size)).toBe(Boolean(oldMeasure));
        if (!size || !oldMeasure) return;
        expect(measurePhotoInCell(size, cell, rects[i])).toStrictEqual({
          canvasPxPerPhotoPx: oldMeasure.k,
          offsetLimitXCellFraction: oldMeasure.mx,
          offsetLimitYCellFraction: oldMeasure.my,
          isAtLeastCellWidth: oldMeasure.overX,
          isAtLeastCellHeight: oldMeasure.overY,
          fillToFitRatio: oldMeasure.sFill,
        });
      });
      expect(clamped === sheet).toBe(!hasChanged);
    }
  }, 60_000);

  it('aligns like the old buttons', () => {
    for (const { sheet, rects, oldRects } of everyCase()) {
      const cell = sheet.cells[0];
      if (cell.photoId === null) continue;
      const size = photos.getPhoto(cell.photoId)?.sizePhotoPx;
      if (!size) continue;
      const measure = measurePhotoInCell(size, cell, rects[0]);
      const oldCell = toOldCell(cell);
      const g = old.geo(oldCell, oldRects[0])!;
      const check = (target: AlignTarget, ox: number, oy: number) => {
        const aligned = getAlignedTransform(cell, measure, target);
        // toBeCloseTo would hide a changed last bit, and toBe tells -0 from 0.
        expect(aligned.offsetXCellFraction + 0).toBe(ox + 0);
        expect(aligned.offsetYCellFraction + 0).toBe(oy + 0);
      };
      check('centerHorizontally', 0, oldCell.oy);
      check('centerVertically', oldCell.ox, 0);
      expect(old.AL).toHaveLength(9);
      for (const [id, , x, y] of old.AL)
        check(
          TARGET_BY_OLD_ID[id],
          x * g.mx * (g.overX ? 1 : -1),
          y * g.my * (g.overY ? 1 : -1),
        );
    }
  }, 60_000);
});
