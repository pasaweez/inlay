import { getLayout } from '../domain/catalog.ts';
import { getPaperSize, sheetPercentToMm } from '../domain/paper.ts';
import type { EdgeAllowance, PaperSizeId, Template } from '../domain/types.ts';

/** An Adjustment level: +12, 0, -5. */
export function formatLevel(level: number): string {
  return (level > 0 ? '+' : '') + Math.round(level);
}

export function formatMm(valuePercent: number, paperWidthMm: number): string {
  return `${sheetPercentToMm(valuePercent, paperWidthMm).toFixed(1)} mm`;
}

export function formatZoomPercent(zoomPercent: number): string {
  return `${Math.round(zoomPercent)}%`;
}

/** "2:3", and "3:2" in Landscape. A ratio with no colon, such as A4, gets an arrow. */
export function formatPaperRatio(
  paperSizeId: PaperSizeId,
  isLandscape: boolean,
): string {
  const { ratioLabel, portraitWidthMm, portraitHeightMm } =
    getPaperSize(paperSizeId);
  if (!isLandscape || portraitWidthMm === portraitHeightMm) return ratioLabel;
  return ratioLabel.includes(':')
    ? ratioLabel.split(':').reverse().join(':')
    : `${ratioLabel} ↔`;
}

/** The name of the Paper Size, with the two numbers turned around in Landscape. */
export function formatPaperName(
  paperSizeId: PaperSizeId,
  isLandscape: boolean,
): string {
  const { name } = getPaperSize(paperSizeId);
  return isLandscape && name.includes('×')
    ? name.replace(/([\d.]+)×([\d.]+)/, '$2×$1')
    : name;
}

export function formatEdgeAllowance({
  sidesMm,
  isMeasured,
}: EdgeAllowance): string {
  const short = (valueMm: number) => String(Number(valueMm.toFixed(1)));
  const { top, right, bottom, left } = sidesMm;
  return isMeasured
    ? `T ${short(top)} · B ${short(bottom)} · L ${short(left)} · R ${short(right)}`
    : `Standard · ${short(Math.max(left, right))} / ${short(Math.max(top, bottom))} mm`;
}

/** The second line of a Template in the list. A ratio without a colon gets no arrow here. */
export function formatTemplateDetails(template: Template): string {
  const { paperSizeId, isLandscape } = template.sheetStyle;
  const { ratioLabel } = getPaperSize(paperSizeId);
  const ratio =
    isLandscape && ratioLabel.includes(':')
      ? ratioLabel.split(':').reverse().join(':')
      : ratioLabel;
  let origin = '';
  if (template.isBuiltIn)
    origin = template.isEdited ? ' · Default, edited' : ' · Default';
  return `${getLayout(template.layoutId).name} · ${ratio}${origin}`;
}
