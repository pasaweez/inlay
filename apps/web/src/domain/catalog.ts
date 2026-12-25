import type {
  AdjustmentId,
  Adjustments,
  EdgeAllowance,
  LayoutId,
  PaperSizeId,
  RectLayoutFraction,
  SheetStyle,
  Template,
} from './types.ts';

export interface Layout {
  id: LayoutId;
  name: string;
  cellRectsLayoutFraction: readonly RectLayoutFraction[];
}
export interface PaperSize {
  id: PaperSizeId;
  ratioLabel: string;
  name: string;
  portraitWidthMm: number;
  portraitHeightMm: number;
  /** Only Story has it. Other papers get their pixels from the dpi. */
  portraitExportWidthCanvasPx: number | null;
}

/** Row by row, from the top left. */
function createGrid(
  columnCount: number,
  rowCount: number,
): RectLayoutFraction[] {
  return Array.from({ length: columnCount * rowCount }, (_, index) => ({
    x: (index % columnCount) / columnCount,
    y: Math.floor(index / columnCount) / rowCount,
    width: 1 / columnCount,
    height: 1 / rowCount,
  }));
}

function rect(
  x: number,
  y: number,
  width: number,
  height: number,
): RectLayoutFraction {
  return { x, y, width, height };
}

function layout(
  id: LayoutId,
  name: string,
  cellRectsLayoutFraction: readonly RectLayoutFraction[],
): Layout {
  return { id, name, cellRectsLayoutFraction };
}

const GRID_OF_4 = layout('g4', 'Grid of 4', createGrid(2, 2));

export const LAYOUTS: readonly Layout[] = [
  GRID_OF_4,
  layout('one', 'Single', [rect(0, 0, 1, 1)]),
  layout('v2', 'Stacked', createGrid(1, 2)),
  layout('h2', 'Side by side', createGrid(2, 1)),
  layout('v3', 'Stack of 3', createGrid(1, 3)),
  layout('t12', 'Feature top', [
    rect(0, 0, 1, 0.5),
    rect(0, 0.5, 0.5, 0.5),
    rect(0.5, 0.5, 0.5, 0.5),
  ]),
  layout('t21', 'Feature bottom', [
    rect(0, 0, 0.5, 0.5),
    rect(0.5, 0, 0.5, 0.5),
    rect(0, 0.5, 1, 0.5),
  ]),
  layout('v4', 'Photo strip', createGrid(1, 4)),
  layout('b13', 'Feature + row', [
    rect(0, 0, 1, 0.6),
    rect(0, 0.6, 1 / 3, 0.4),
    rect(1 / 3, 0.6, 1 / 3, 0.4),
    rect(2 / 3, 0.6, 1 / 3, 0.4),
  ]),
  layout('l13', 'Feature + column', [
    rect(0, 0, 0.6, 1),
    rect(0.6, 0, 0.4, 1 / 3),
    rect(0.6, 1 / 3, 0.4, 1 / 3),
    rect(0.6, 2 / 3, 0.4, 1 / 3),
  ]),
  layout('g6', 'Grid of 6', createGrid(2, 3)),
  layout('g8', 'Grid of 8', createGrid(2, 4)),
  layout('g9', 'Grid of 9', createGrid(3, 3)),
  layout('g12', 'Grid of 12', createGrid(3, 4)),
  layout('g16', 'Contact sheet', createGrid(4, 4)),
];

/** An unknown id gives "Grid of 4". */
export function getLayout(layoutId: LayoutId): Layout {
  return LAYOUTS.find((candidate) => candidate.id === layoutId) ?? GRID_OF_4;
}

function paperSize(
  id: PaperSizeId,
  ratioLabel: string,
  name: string,
  portraitWidthMm: number,
  portraitHeightMm: number,
  portraitExportWidthCanvasPx: number | null = null,
): PaperSize {
  return {
    id,
    ratioLabel,
    name,
    portraitWidthMm,
    portraitHeightMm,
    portraitExportWidthCanvasPx,
  };
}

/** The first one is used for an unknown id. */
export const PAPER_SIZES: readonly PaperSize[] = [
  paperSize('4x6in', '2:3', '4×6 in', 101.6, 152.4),
  paperSize('5x7in', '5:7', '5×7 in', 127, 177.8),
  paperSize('6x8in', '3:4', '6×8 in', 152.4, 203.2),
  paperSize('8x10in', '4:5', '8×10 in', 203.2, 254),
  paperSize('6x6in', '1:1', '6×6 in', 152.4, 152.4),
  paperSize('a4', 'A4', '210×297 mm', 210, 297),
  paperSize('story', '9:16', 'Story', 108, 192, 1080),
];

// Tint: minus pulls toward green, plus toward magenta.
export const ADJUSTMENT_IDS: readonly AdjustmentId[] = [
  'contrast',
  'brightness',
  'blackPoint',
  'saturation',
  'warmth',
  'tint',
];

export const NEUTRAL_ADJUSTMENTS: Adjustments = {
  contrast: 0,
  brightness: 0,
  blackPoint: 0,
  saturation: 0,
  warmth: 0,
  tint: 0,
};

// Glossy photo paper printed with the printer's plain-paper setting.
const BROTHER_GLOSSY: Template = {
  id: 'print4',
  name: 'Brother Glossy',
  layoutId: 'g4',
  sheetStyle: {
    paperSizeId: '4x6in',
    isLandscape: false,
    marginPercent: { top: 0, right: 0, bottom: 0, left: 0 },
    spacingPercent: 0,
    cornerRadiusPercent: 0,
    backgroundColor: '#ffffff',
    defaultFitMode: 'fill',
    isBorderlessPrint: true,
  },
  adjustments: {
    ...NEUTRAL_ADJUSTMENTS,
    contrast: 15,
    blackPoint: 8,
    saturation: 12,
  },
  photoTransforms: [],
  isBuiltIn: true,
  isEdited: false,
  updatedAt: null,
};

// New Projects keep the framed look. The Brother Template is edge to edge.
export const NEW_PROJECT_SHEET_STYLE: SheetStyle = {
  ...BROTHER_GLOSSY.sheetStyle,
  marginPercent: { top: 3.5, right: 3.5, bottom: 3.5, left: 3.5 },
  spacingPercent: 1.5,
  defaultFitMode: 'fill',
  isBorderlessPrint: false,
};

export const BUILT_IN_TEMPLATES: readonly Template[] = [
  BROTHER_GLOSSY,
  {
    id: 'a4x16',
    name: 'A4 contact sheet',
    layoutId: 'g16',
    sheetStyle: {
      paperSizeId: 'a4',
      isLandscape: false,
      marginPercent: {
        top: 1.4286,
        right: 4.814,
        bottom: 1.4286,
        left: 4.814,
      },
      spacingPercent: 0.7257,
      cornerRadiusPercent: 0,
      backgroundColor: '#ffffff',
      defaultFitMode: 'fill',
      isBorderlessPrint: false,
    },
    adjustments: NEUTRAL_ADJUSTMENTS,
    photoTransforms: [],
    isBuiltIn: true,
    isEdited: false,
    updatedAt: null,
  },
];

export const STANDARD_EDGE_ALLOWANCE: EdgeAllowance = {
  sidesMm: { top: 3, right: 2, bottom: 3, left: 2 },
  isMeasured: false,
};

export const MAX_SHEET_COUNT = 24;
export const MAX_PHOTO_SIDE_PHOTO_PX = 3000;
