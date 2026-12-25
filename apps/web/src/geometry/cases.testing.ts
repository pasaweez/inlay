/** Inputs that the old and the new code both get. */
import {
  LAYOUTS,
  NEW_PROJECT_SHEET_STYLE,
  NEUTRAL_ADJUSTMENTS,
  PAPER_SIZES,
  STANDARD_EDGE_ALLOWANCE,
} from '../domain/catalog.ts';
import { getHeightToWidthRatio } from '../domain/paper.ts';
import type {
  Cell,
  EdgeAllowance,
  RotationDeg,
  SheetStyle,
  SizeCanvasPx,
} from '../domain/types.ts';
import {
  loadOldDrawing,
  toOldAdjustments,
  toOldEdges,
  toOldStyle,
  type OldDrawing,
  type OldEnvironment,
  type OldSheet,
} from './oldDrawing.testing.ts';

/** A repeatable random number from 0 up to 1. */
export function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

export const EDGE_ALLOWANCES: readonly EdgeAllowance[] = [
  STANDARD_EDGE_ALLOWANCE,
  { sidesMm: { top: 0, right: 0, bottom: 0, left: 0 }, isMeasured: true },
  { sidesMm: { top: 4.5, right: 1, bottom: 2, left: 6 }, isMeasured: true },
];

const STYLE_VARIANTS: readonly Partial<SheetStyle>[] = [
  {},
  {
    marginPercent: { top: 0, right: 0, bottom: 0, left: 0 },
    spacingPercent: 0,
  },
  {
    marginPercent: { top: 0, right: 7.3, bottom: 2.1, left: 0 },
    spacingPercent: 0.7257,
    cornerRadiusPercent: 3.3,
  },
  {
    marginPercent: { top: 15, right: 15, bottom: 15, left: 15 },
    spacingPercent: 6,
    cornerRadiusPercent: 8,
  },
];

/** Every paper, both orientations, with and without Borderless Print, and four frames. */
export function* everyStyle(): Generator<SheetStyle> {
  for (const paper of PAPER_SIZES)
    for (const isLandscape of [false, true])
      for (const isBorderlessPrint of [false, true])
        for (const variant of STYLE_VARIANTS)
          yield {
            ...NEW_PROJECT_SHEET_STYLE,
            ...variant,
            paperSizeId: paper.id,
            isLandscape,
            isBorderlessPrint,
          };
}

export const LAYOUT_IDS = LAYOUTS.map((layout) => layout.id);

export function getCanvasSize(style: SheetStyle, width: number): SizeCanvasPx {
  return { width, height: Math.round(width * getHeightToWidthRatio(style)) };
}

export function randomCell(random: () => number, photoId: string | null): Cell {
  const pick = <T>(values: readonly T[]) =>
    values[Math.floor(random() * values.length)];
  return {
    photoId,
    offsetXCellFraction: pick([0, random() * 2 - 1, random() * 0.2 - 0.1]),
    offsetYCellFraction: pick([0, random() * 2 - 1, 1 / 6]),
    zoomRatio: pick([1, 2, 6, 1 + random() * 5]),
    rotationDeg: pick<RotationDeg>([0, 90, 180, 270]),
    isFlippedHorizontally: random() < 0.3,
    isFlippedVertically: random() < 0.3,
    fitMode: random() < 0.5 ? 'fill' : 'fit',
  };
}

/** Loads the old code with everything it does not need left empty. */
export function loadOldGeometry(
  source: string,
  environment: Partial<OldEnvironment> = {},
): OldDrawing {
  return loadOldDrawing(source, {
    document: { createElement: () => ({ getContext: () => null }) },
    performance: { now: () => 0 },
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: () => 0,
    localStorage: { getItem: () => null },
    previewCanvas: { width: 0, height: 0 },
    previewSource: () => null,
    sizeSelect: { innerHTML: '', selectedIndex: 0, value: '' },
    templates: () => [],
    Date,
    ...environment,
  });
}

export function setOldProject(
  old: OldDrawing,
  style: SheetStyle,
  sheets: OldSheet[] = [],
) {
  old.setScene({
    project: {
      sheets,
      cur: 0,
      style: toOldStyle(style),
      adj: toOldAdjustments(NEUTRAL_ADJUSTMENTS),
    },
    selectedCellIndex: -1,
    selectedAtMs: 0,
    isSwapMode: false,
    isShowingOriginal: false,
    guides: [],
    guidesShownAtMs: 0,
    stretch: null,
  });
}

export function edgeStorage(allowance: EdgeAllowance) {
  return {
    getItem: () => JSON.stringify(toOldEdges(allowance.sidesMm)),
  };
}
