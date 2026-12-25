import { describe, expect, it } from 'vitest';
import { clampNumber } from './numbers.ts';
import { oldApp } from './oldApp.testing.ts';
import {
  createCell,
  createId,
  createProject,
  createSheet,
  emptyCell,
  getCurrentSheet,
  getPhotoTransform,
  hasPhotos,
  refillLayout,
} from './project.ts';

const filled = (photoId: string) => ({
  ...createCell('fit'),
  photoId,
  zoomRatio: 2,
});

describe('project', () => {
  it('makes the empty Cell of the old app', () => {
    const old = oldApp.newCell();
    expect(createCell('fill')).toStrictEqual({
      photoId: old.img,
      offsetXCellFraction: old.ox,
      offsetYCellFraction: old.oy,
      zoomRatio: old.s,
      rotationDeg: old.rot,
      isFlippedHorizontally: old.fx,
      isFlippedVertically: old.fy,
      fitMode: old.fit,
    });
  });

  it('makes ids that start with the prefix', () => {
    expect(createId('t')).toMatch(/^t[0-9a-z]{9,}$/);
    expect(createId('s')).not.toBe(createId('s'));
  });

  it('starts with one empty "Grid of 4" Sheet', () => {
    const sheet = getCurrentSheet(createProject());
    expect(sheet.layoutId).toBe('g4');
    expect(sheet.cells).toHaveLength(4);
    expect(hasPhotos(sheet)).toBe(false);
  });

  it('keeps only the Fit Mode of an emptied Cell', () => {
    expect(emptyCell(filled('a'))).toStrictEqual(createCell('fit'));
  });

  it('gives the Photo Transform without the Photo', () => {
    expect(getPhotoTransform(filled('a'))).not.toHaveProperty('photoId');
    expect(getPhotoTransform(filled('a')).zoomRatio).toBe(2);
  });

  it('moves the filled Cells to the front and drops the extra Photos', () => {
    const cells = [createCell('fill'), filled('a'), filled('b'), filled('c')];
    expect(refillLayout(cells, 'h2', 'fill')).toStrictEqual([
      filled('a'),
      filled('b'),
    ]);
    expect(refillLayout([filled('a')], 'h2', 'fill')[1]).toStrictEqual(
      createCell('fill'),
    );
  });

  it('knows when a Sheet has a Photo', () => {
    const sheet = createSheet('h2', 'fill');
    expect(hasPhotos({ ...sheet, cells: [filled('a')] })).toBe(true);
  });

  it('clamps a number', () => {
    expect([-1, 0.5, 2].map((value) => clampNumber(value, 0, 1))).toStrictEqual(
      [0, 0.5, 1],
    );
  });
});
