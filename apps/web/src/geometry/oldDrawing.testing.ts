/**
 * The geometry, drawing, and export functions of the old app, cut from index.html and run as
 * they are. It has no Node import, so that the pixel comparison in a browser can use it too.
 */
import type {
  Adjustments,
  Cell,
  PaperSizeId,
  Sheet,
  SheetStyle,
  Sides,
} from '../domain/types.ts';

const OLD_PAPER_IDS: Record<PaperSizeId, string> = {
  '4x6in': '4x6',
  '5x7in': '5x7',
  '6x8in': '3x4',
  '8x10in': '4x5',
  '6x6in': 'sq',
  a4: 'a4',
  story: 'story',
};

export function toOldStyle(style: SheetStyle) {
  const { top, right, bottom, left } = style.marginPercent;
  return {
    size: OLD_PAPER_IDS[style.paperSizeId],
    land: style.isLandscape,
    m: { t: top, r: right, b: bottom, l: left },
    gap: style.spacingPercent,
    radius: style.cornerRadiusPercent,
    bg: style.backgroundColor,
    fit: style.defaultFitMode,
    bl: style.isBorderlessPrint,
  };
}

export function toOldCell(cell: Cell) {
  return {
    img: cell.photoId,
    ox: cell.offsetXCellFraction,
    oy: cell.offsetYCellFraction,
    s: cell.zoomRatio,
    rot: cell.rotationDeg as number,
    fx: cell.isFlippedHorizontally,
    fy: cell.isFlippedVertically,
    fit: cell.fitMode as string,
  };
}
export type OldCell = ReturnType<typeof toOldCell>;

export function toOldSheet(sheet: Sheet) {
  return {
    id: sheet.id,
    layoutId: sheet.layoutId as string,
    cells: sheet.cells.map(toOldCell),
  };
}
export type OldSheet = ReturnType<typeof toOldSheet>;

export function toOldAdjustments({ blackPoint, ...rest }: Adjustments) {
  return { ...rest, black: blackPoint };
}

export function toOldEdges(sidesMm: Sides<number>) {
  const { top, right, bottom, left } = sidesMm;
  return { v: 1, t: top, r: right, b: bottom, l: left, measured: true };
}

export interface OldRect {
  x: number;
  y: number;
  w: number;
  h: number;
  cv?: { x: number; y: number; w: number; h: number };
  edge?: { l: boolean; r: boolean; t: boolean; b: boolean };
}
export interface OldPhoto {
  w?: number;
  h?: number;
  status: string;
}

export interface OldState {
  sheets: OldSheet[];
  cur: number;
  style: ReturnType<typeof toOldStyle>;
  adj: ReturnType<typeof toOldAdjustments>;
}

/** What the old code reads from global variables. */
export interface OldScene {
  project: OldState;
  selectedCellIndex: number;
  selectedAtMs: number;
  isSwapMode: boolean;
  isShowingOriginal: boolean;
  guides: { a: string; p: number }[];
  guidesShownAtMs: number;
  stretch: {
    i: number;
    dx: number;
    dy: number;
    s?: number | null;
  } | null;
}

export interface OldEnvironment {
  document: unknown;
  performance: { now(): number };
  matchMedia: (query: string) => { matches: boolean };
  requestAnimationFrame: (callback: () => void) => number;
  localStorage: { getItem(key: string): string | null };
  previewCanvas: unknown;
  previewSource: (photoId: string) => unknown;
  /** The value of the Export Size list, and its position. */
  sizeSelect: { innerHTML: string; selectedIndex: number; value: string };
  templates: () => unknown[];
  Date: DateConstructor;
  /** Only sheetBlob() reads these two. */
  exportFormat?: 'jpg' | 'png';
  decodeImage?: (file: unknown) => Promise<unknown>;
}

export interface OldDrawing {
  setScene(scene: OldScene): void;
  images: Map<string, OldPhoto>;
  anims: Map<string, Record<string, unknown>>;
  cellRects(width: number, height: number, sheet: OldSheet): OldRect[];
  printFrame(
    width: number,
    height: number,
    edges: unknown,
  ): { x: number; y: number; w: number; h: number } | null;
  geo(
    cell: OldCell,
    rect: OldRect,
  ): {
    k: number;
    mx: number;
    my: number;
    overX: boolean;
    overY: boolean;
    sFill: number;
  } | null;
  renderSheet(
    target: unknown,
    sheet: OldSheet,
    options: Record<string, unknown>,
  ): boolean;
  adjust(context: unknown, width: number, height: number): void;
  snapAxis(
    raw: number,
    limit: number,
    threshold: number,
    start: number,
    size: number,
    axis: string,
    guides: { a: string; p: number }[],
    isOver: boolean,
  ): number;
  snapZoom(zoom: number): number;
  draw(): void;
  xfade(durationMs: number): void;
  sizeOptions(): void;
  jfifDpi(blob: Blob, dpi: number): Promise<Blob>;
  stamp(): string;
  testSheetBlob(): Promise<Blob>;
  colorSheetBlob(): Promise<Blob>;
  sheetBlob(sheet: OldSheet): Promise<Blob>;
  /** Uses the size of previewCanvas and the current Sheet. -1 when no Cell has the point. */
  hit(point: { x: number; y: number }): number;
  /** Stretch of an Offset, line 724. */
  rb(raw: number, shown: number): number;
  /** The Zoom that line 719 draws for a raw Zoom below 1. */
  stretchZoom(raw: number): number;
  /** Id, name, and direction of each Align button. */
  AL: [string, string, number, number][];
}

const RESULT_NAMES = [
  'images',
  'anims',
  'cellRects',
  'printFrame',
  'geo',
  'renderSheet',
  'adjust',
  'snapAxis',
  'snapZoom',
  'draw',
  'xfade',
  'sizeOptions',
  'jfifDpi',
  'stamp',
  'testSheetBlob',
  'colorSheetBlob',
  'sheetBlob',
  'hit',
  'rb',
  'stretchZoom',
  'AL',
];

export function loadOldDrawing(
  source: string,
  environment: OldEnvironment,
): OldDrawing {
  /** The text of the old app from `start` up to, but not with, `end`. */
  const cut = (start: string, end: string) => {
    const from = source.indexOf(start);
    const to = source.indexOf(end, from + start.length);
    if (from < 0 || to < 0) throw new Error(`Not in index.html: ${start}`);
    return source.slice(from, to);
  };
  const declarations = [
    cut('const RM=', '\n'),
    cut('const clone=', 'const clamp='),
    cut('const clamp=', '\n'),
    cut('const grid=', 'const FRAME='),
    cut('const BUILTIN=', 'const BGS='),
    cut('const ease=', 'const fitOf='),
    cut('const fitOf=', 'const emptyLike='),
    cut('/* geometry */', '/* preview bitmaps'),
    cut('let raf=0; function draw()', 'function fit()'),
    cut('function snapAxis', 'const ptrs='),
    cut('function sizeOptions', 'function exportUI'),
    cut('async function sheetBlob', 'async function jfifDpi'),
    cut('async function jfifDpi', 'async function saveBlob'),
    cut('async function testSheetBlob', "$('#edgeSave')"),
    cut('const CC24=', "$('#colorRow')"),
    cut('function hit(p)', '\n'),
    cut('const rb=', '; const dx='),
    `const stretchZoom=raw=>(${cut('1-(1-1/((1-raw)', '}:null;')});`,
    cut('const AL=', '\n'),
  ].join('\n');

  const body = `
const {document,performance,matchMedia,requestAnimationFrame,localStorage,Date}=environment;
let P, sel=-1, selAt=0, comparing=false, swapMode=false, guides=[], guideAt=0;
const anims=new Map(), images=new Map();
const cv=environment.previewCanvas, previewSrc=environment.previewSource;
const sh=()=>P.sheets[P.cur];
const allT=environment.templates, fmt=environment.exportFormat, decodeImg=environment.decodeImage;
const $=id=>id==='#size'?environment.sizeSelect:{classList:{toggle(){}}};
${declarations}
const setScene=s=>{P=s.project; sel=s.selectedCellIndex; selAt=s.selectedAtMs; swapMode=s.isSwapMode; comparing=s.isShowingOriginal; guides=s.guides; guideAt=s.guidesShownAtMs; pan=s.stretch};
return {setScene, ${RESULT_NAMES.join(', ')}};`;

  // eslint-disable-next-line typescript/no-implied-eval, typescript/no-unsafe-call
  return new Function('environment', body)(environment) as OldDrawing;
}
