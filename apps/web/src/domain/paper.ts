import { PAPER_SIZES, type PaperSize } from './catalog.ts';
import type { PaperSizeId, SheetStyle } from './types.ts';

type Paper = Pick<SheetStyle, 'paperSizeId' | 'isLandscape'>;

/** An unknown id gives 4x6 in. */
export function getPaperSize(paperSizeId: PaperSizeId): PaperSize {
  return (
    PAPER_SIZES.find((candidate) => candidate.id === paperSizeId) ??
    PAPER_SIZES[0]
  );
}

export function getPaperWidthMm(paper: Paper): number {
  const size = getPaperSize(paper.paperSizeId);
  return paper.isLandscape ? size.portraitHeightMm : size.portraitWidthMm;
}

export function getHeightToWidthRatio(paper: Paper): number {
  const { portraitWidthMm, portraitHeightMm } = getPaperSize(paper.paperSizeId);
  return paper.isLandscape
    ? portraitWidthMm / portraitHeightMm
    : portraitHeightMm / portraitWidthMm;
}

// The order of the operations is the old one, so that the floating point results are equal.
export function sheetPercentToMm(
  valuePercent: number,
  paperWidthMm: number,
): number {
  return (valuePercent * paperWidthMm) / 100;
}

export function mmToSheetPercent(
  valueMm: number,
  paperWidthMm: number,
): number {
  return (valueMm / paperWidthMm) * 100;
}
