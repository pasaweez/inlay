import { describe, expect, it } from 'vitest';
import { PAPER_SIZES } from './catalog.ts';
import {
  getHeightToWidthRatio,
  getPaperSize,
  getPaperWidthMm,
  mmToSheetPercent,
  sheetPercentToMm,
} from './paper.ts';
import type { PaperSizeId } from './types.ts';

describe('paper', () => {
  it('gives 4x6 in for an unknown id', () => {
    expect(getPaperSize('letter' as PaperSizeId).id).toBe('4x6in');
  });

  it('turns width and height for Landscape', () => {
    for (const { id, portraitWidthMm, portraitHeightMm } of PAPER_SIZES) {
      const portrait = { paperSizeId: id, isLandscape: false };
      const landscape = { paperSizeId: id, isLandscape: true };
      expect(getPaperWidthMm(portrait)).toBe(portraitWidthMm);
      expect(getPaperWidthMm(landscape)).toBe(portraitHeightMm);
      expect(getHeightToWidthRatio(portrait)).toBe(
        portraitHeightMm / portraitWidthMm,
      );
      expect(getHeightToWidthRatio(landscape)).toBe(
        portraitWidthMm / portraitHeightMm,
      );
    }
  });

  it('converts between sheet percent and millimetres', () => {
    expect(sheetPercentToMm(3.5, 101.6)).toBe((3.5 * 101.6) / 100);
    expect(mmToSheetPercent(3, 101.6)).toBe((3 / 101.6) * 100);
  });
});
