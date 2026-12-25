// Saved data and Template files keep the old short names, so that both apps can read each other.
import {
  LAYOUTS,
  NEUTRAL_ADJUSTMENTS,
  NEW_PROJECT_SHEET_STYLE,
  STANDARD_EDGE_ALLOWANCE,
} from '../domain/catalog.ts';
import { clampNumber } from '../domain/numbers.ts';
import type {
  Adjustments,
  Cell,
  EdgeAllowance,
  FitMode,
  PaperSizeId,
  Photo,
  PhotoTransform,
  Project,
  RotationDeg,
  Sheet,
  SheetStyle,
  Template,
} from '../domain/types.ts';

type Saved = Record<string, unknown>;

const SAVED_PAPER_SIZES: Record<PaperSizeId, string> = {
  '4x6in': '4x6',
  '5x7in': '5x7',
  '6x8in': '3x4',
  '8x10in': '4x5',
  '6x6in': 'sq',
  a4: 'a4',
  story: 'story',
};

/** Reads any value as an object, because saved data can be anything. */
function asSaved(value: unknown): Saved {
  return (value ?? {}) as Saved;
}

function readFitMode(saved: unknown): FitMode {
  return saved === 'fit' ? 'fit' : 'fill';
}

function readSavedPaperSizeId(saved: unknown): PaperSizeId {
  const entry = Object.entries(SAVED_PAPER_SIZES).find(
    ([, savedId]) => savedId === saved,
  );
  return (entry?.[0] as PaperSizeId | undefined) ?? '4x6in';
}

/** A missing field gets the value of a new Project. A field that is present stays, even a wrong one. */
export function readSavedSheetStyle(saved: unknown): SheetStyle {
  const style: Saved = {
    ...toSavedSheetStyle(NEW_PROJECT_SHEET_STYLE),
    ...asSaved(saved),
  };
  // The first version had one Margin for all sides, in `pad`.
  const oneMarginPercent = asSaved(saved).pad ?? 3.5;
  const margin = asSaved(
    asSaved(saved).m
      ? style.m
      : {
          t: oneMarginPercent,
          r: oneMarginPercent,
          b: oneMarginPercent,
          l: oneMarginPercent,
        },
  );
  return {
    paperSizeId: readSavedPaperSizeId(style.size),
    isLandscape: Boolean(style.land),
    marginPercent: {
      top: margin.t as number,
      right: margin.r as number,
      bottom: margin.b as number,
      left: margin.l as number,
    },
    spacingPercent: style.gap as number,
    cornerRadiusPercent: style.radius as number,
    // A Template file can hold anything here. A value that is not text would stop the whole app.
    backgroundColor:
      typeof style.bg === 'string'
        ? style.bg
        : NEW_PROJECT_SHEET_STYLE.backgroundColor,
    defaultFitMode: readFitMode(style.fit),
    isBorderlessPrint: Boolean(style.bl),
  };
}

// The order of the keys is the old one, so that a Template file has the same text.
function toSavedSheetStyle(sheetStyle: SheetStyle): Saved {
  const { marginPercent } = sheetStyle;
  return {
    gap: sheetStyle.spacingPercent,
    radius: sheetStyle.cornerRadiusPercent,
    bg: sheetStyle.backgroundColor,
    m: {
      t: marginPercent.top,
      r: marginPercent.right,
      b: marginPercent.bottom,
      l: marginPercent.left,
    },
    size: SAVED_PAPER_SIZES[sheetStyle.paperSizeId],
    land: sheetStyle.isLandscape,
    fit: sheetStyle.defaultFitMode,
    bl: sheetStyle.isBorderlessPrint,
  };
}

function readSavedAdjustments(saved: unknown): Adjustments {
  const levels: Saved = {
    ...toSavedAdjustments(NEUTRAL_ADJUSTMENTS),
    ...asSaved(saved),
  };
  return {
    contrast: levels.contrast as number,
    brightness: levels.brightness as number,
    blackPoint: levels.black as number,
    saturation: levels.saturation as number,
    warmth: levels.warmth as number,
    tint: levels.tint as number,
  };
}

function toSavedAdjustments(adjustments: Adjustments): Saved {
  return {
    contrast: adjustments.contrast,
    brightness: adjustments.brightness,
    black: adjustments.blackPoint,
    saturation: adjustments.saturation,
    warmth: adjustments.warmth,
    tint: adjustments.tint,
  };
}

function readSavedCell(saved: unknown): Cell {
  const cell = asSaved(saved);
  return {
    photoId: cell.img as string | null,
    offsetXCellFraction: cell.ox as number,
    offsetYCellFraction: cell.oy as number,
    zoomRatio: cell.s as number,
    rotationDeg: cell.rot as RotationDeg,
    isFlippedHorizontally: cell.fx as boolean,
    isFlippedVertically: cell.fy as boolean,
    fitMode: readFitMode(cell.fit),
  };
}

function toSavedPhotoTransform(transform: PhotoTransform): Saved {
  return {
    ox: transform.offsetXCellFraction,
    oy: transform.offsetYCellFraction,
    s: transform.zoomRatio,
    rot: transform.rotationDeg,
    fx: transform.isFlippedHorizontally,
    fy: transform.isFlippedVertically,
    fit: transform.fitMode,
  };
}

function readSavedSheet(saved: unknown): Sheet {
  const sheet = asSaved(saved);
  return {
    id: sheet.id as string,
    layoutId: sheet.layoutId as Sheet['layoutId'],
    cells: (sheet.cells as unknown[]).map(readSavedCell),
  };
}

/** null when there are no Sheets, or when the record is too broken to read. */
export function readSavedProject(saved: unknown): Project | null {
  const project = asSaved(saved);
  const sheets = project.sheets;
  if (!Array.isArray(sheets) || sheets.length === 0) return null;
  try {
    return {
      sheets: sheets.map(readSavedSheet),
      currentSheetIndex: clampNumber(
        (project.cur as number) || 0,
        0,
        sheets.length - 1,
      ),
      sheetStyle: readSavedSheetStyle(project.style),
      adjustments: readSavedAdjustments(project.adj),
    };
  } catch {
    return null;
  }
}

export function toSavedProject(project: Project): unknown {
  return {
    version: 4,
    sheets: project.sheets.map((sheet) => ({
      id: sheet.id,
      layoutId: sheet.layoutId,
      cells: sheet.cells.map((cell) => ({
        img: cell.photoId,
        ...toSavedPhotoTransform(cell),
      })),
    })),
    cur: project.currentSheetIndex,
    style: toSavedSheetStyle(project.sheetStyle),
    adj: toSavedAdjustments(project.adjustments),
  };
}

// A missing or zero value in a Template means the value of a new Cell.
function readSavedPhotoTransform(saved: unknown): PhotoTransform {
  const transform = asSaved(saved);
  return {
    offsetXCellFraction: (transform.ox as number) || 0,
    offsetYCellFraction: (transform.oy as number) || 0,
    zoomRatio: (transform.s as number) || 1,
    rotationDeg: (transform.rot as RotationDeg) || 0,
    isFlippedHorizontally: Boolean(transform.fx),
    isFlippedVertically: Boolean(transform.fy),
    fitMode: readFitMode(transform.fit),
  };
}

/** null when the name is not text or the Layout is unknown. */
export function readSavedTemplate(saved: unknown): Template | null {
  const template = asSaved(saved);
  const layout = LAYOUTS.find(({ id }) => id === template.layoutId);
  if (typeof template.name !== 'string' || !layout) return null;
  const cells = Array.isArray(template.cells) ? template.cells : [];
  return {
    id: typeof template.id === 'string' ? template.id : '',
    name: template.name,
    layoutId: layout.id,
    sheetStyle: readSavedSheetStyle(template.style),
    adjustments: readSavedAdjustments(template.adj),
    photoTransforms: cells.map(readSavedPhotoTransform),
    isBuiltIn: Boolean(template.builtin),
    // Old records can have `edited` by accident. Where a record is stored tells if it was edited.
    isEdited: false,
    updatedAt: (template.updatedAt as string | undefined) ?? null,
  };
}

export function toSavedTemplate(template: Template): unknown {
  return {
    id: template.id,
    name: template.name,
    version: 4,
    layoutId: template.layoutId,
    style: toSavedSheetStyle(template.sheetStyle),
    adj: toSavedAdjustments(template.adjustments),
    cells: template.photoTransforms.map(toSavedPhotoTransform),
    ...(template.updatedAt === null ? {} : { updatedAt: template.updatedAt }),
    ...(template.isBuiltIn ? { builtin: true } : {}),
  };
}

export function readSavedEdgeAllowance(saved: unknown): EdgeAllowance {
  const allowance = asSaved(saved);
  const isUsable =
    allowance.v === 1 &&
    // The global isFinite, as before: it also takes "3" and null.
    ['t', 'r', 'b', 'l'].every((side) => isFinite(allowance[side] as number));
  if (!isUsable) return STANDARD_EDGE_ALLOWANCE;
  return {
    sidesMm: {
      top: Number(allowance.t),
      right: Number(allowance.r),
      bottom: Number(allowance.b),
      left: Number(allowance.l),
    },
    isMeasured: Boolean(allowance.measured),
  };
}

export function toSavedEdgeAllowance(
  edgeAllowance: EdgeAllowance,
  measuredAt: Date,
): unknown {
  const { sidesMm } = edgeAllowance;
  return {
    v: 1,
    t: sidesMm.top,
    r: sidesMm.right,
    b: sidesMm.bottom,
    l: sidesMm.left,
    measured: edgeAllowance.isMeasured,
    at: measuredAt.toISOString(),
  };
}

/** Very old records hold a `blob` in place of `buf`. */
export function readSavedPhoto(photoId: string, saved: unknown): Photo {
  const record = asSaved(saved);
  return {
    id: photoId,
    fileName: record.name as string,
    status: 'ready',
    sizePhotoPx: { width: record.w as number, height: record.h as number },
    file: readSavedPhotoFile(record),
    thumbnailUrl: (record.thumb as string | undefined) ?? null,
  };
}

function readSavedPhotoFile(record: Saved): Blob | null {
  if (record.blob instanceof Blob && record.blob.size) return record.blob;
  if (!record.buf) return null;
  return new Blob([record.buf as ArrayBuffer], {
    type: (record.type as string) || 'image/jpeg',
  });
}

/** True for a very old record that must be saved again. */
export function isSavedAsBlob(saved: unknown): boolean {
  return !asSaved(saved).buf && readSavedPhotoFile(asSaved(saved)) !== null;
}

/** The file goes in as ArrayBuffer: iOS loses a saved Blob. */
export async function toSavedPhoto(photo: Photo): Promise<unknown> {
  const { file, sizePhotoPx } = photo;
  if (!file || !sizePhotoPx) throw new Error('The Photo has no file to save');
  return {
    w: sizePhotoPx.width,
    h: sizePhotoPx.height,
    buf: await file.arrayBuffer(),
    type: file.type || 'image/jpeg',
    thumb: photo.thumbnailUrl,
    name: photo.fileName,
  };
}
