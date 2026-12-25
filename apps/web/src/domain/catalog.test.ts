import { describe, expect, it } from 'vitest';
import {
  ADJUSTMENT_IDS,
  BUILT_IN_TEMPLATES,
  getLayout,
  LAYOUTS,
  MAX_PHOTO_SIDE_PHOTO_PX,
  MAX_SHEET_COUNT,
  NEUTRAL_ADJUSTMENTS,
  NEW_PROJECT_SHEET_STYLE,
  PAPER_SIZES,
  STANDARD_EDGE_ALLOWANCE,
} from './catalog.ts';
import {
  oldApp,
  type OldAdjustments,
  type OldStyle,
} from './oldApp.testing.ts';
import type { LayoutId } from './types.ts';

const PAPER_IDS: Record<string, string> = {
  '4x6': '4x6in',
  '5x7': '5x7in',
  '3x4': '6x8in',
  '4x5': '8x10in',
  sq: '6x6in',
  a4: 'a4',
  story: 'story',
};

const toSheetStyle = (style: OldStyle) => ({
  paperSizeId: PAPER_IDS[style.size],
  isLandscape: style.land,
  marginPercent: {
    top: style.m.t,
    right: style.m.r,
    bottom: style.m.b,
    left: style.m.l,
  },
  spacingPercent: style.gap,
  cornerRadiusPercent: style.radius,
  backgroundColor: style.bg,
  defaultFitMode: style.fit,
  isBorderlessPrint: style.bl,
});

const toAdjustments = ({ black, ...rest }: OldAdjustments) => ({
  ...rest,
  blackPoint: black,
});

describe('the fixed lists of the old app', () => {
  it('has the same Layouts in the same order', () => {
    expect(LAYOUTS).toStrictEqual(
      oldApp.LAYOUTS.map((old) => ({
        id: old.id,
        name: old.n,
        cellRectsLayoutFraction: old.c.map(([x, y, width, height]) => ({
          x,
          y,
          width,
          height,
        })),
      })),
    );
  });

  it('gives "Grid of 4" for an unknown Layout', () => {
    expect(getLayout('nope' as LayoutId).id).toBe('g4');
  });

  it('has the same Paper Sizes in the same order', () => {
    expect(PAPER_SIZES).toStrictEqual(
      oldApp.SIZES.map((old) => ({
        id: PAPER_IDS[old.id],
        ratioLabel: old.r,
        name: old.n,
        portraitWidthMm: old.w,
        portraitHeightMm: old.h,
        portraitExportWidthCanvasPx: old.px ?? null,
      })),
    );
  });

  it('has the same Adjustments', () => {
    expect(ADJUSTMENT_IDS).toStrictEqual(
      oldApp.ADJ.map(([id]) => (id === 'black' ? 'blackPoint' : id)),
    );
    expect(NEUTRAL_ADJUSTMENTS).toStrictEqual(toAdjustments(oldApp.ZERO));
  });
});

describe('the start values of the old app', () => {
  it('has the same Sheet Style for a new Project', () => {
    expect(NEW_PROJECT_SHEET_STYLE).toStrictEqual(
      toSheetStyle(oldApp.NEWSTYLE()),
    );
  });

  it('has the same Built-in Templates', () => {
    expect(BUILT_IN_TEMPLATES).toStrictEqual(
      oldApp.BUILTINS.map((old) => ({
        id: old.id,
        name: old.name,
        layoutId: old.layoutId,
        // The old app fills the missing style fields when it applies a Template.
        sheetStyle: toSheetStyle(oldApp.migrate(old.style)),
        adjustments: toAdjustments(old.adj),
        photoTransforms: old.cells,
        isBuiltIn: true,
        isEdited: false,
        updatedAt: null,
      })),
    );
  });

  it('has the same Edge Allowance and limits', () => {
    const { t, r, b, l, measured } = oldApp.FITDEF;
    expect(STANDARD_EDGE_ALLOWANCE).toStrictEqual({
      sidesMm: { top: t, right: r, bottom: b, left: l },
      isMeasured: measured,
    });
    expect(MAX_SHEET_COUNT).toBe(oldApp.MAXS);
    expect(MAX_PHOTO_SIDE_PHOTO_PX).toBe(oldApp.MAXPX);
  });
});
