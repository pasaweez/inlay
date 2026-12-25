export type PhotoId = string;
export type SheetId = string;
export type TemplateId = string;

export type LayoutId =
  | 'g4'
  | 'one'
  | 'v2'
  | 'h2'
  | 'v3'
  | 't12'
  | 't21'
  | 'v4'
  | 'b13'
  | 'l13'
  | 'g6'
  | 'g8'
  | 'g9'
  | 'g12'
  | 'g16';
export type PaperSizeId =
  '4x6in' | '5x7in' | '6x8in' | '8x10in' | '6x6in' | 'a4' | 'story';
export type FitMode = 'fill' | 'fit';
export type RotationDeg = 0 | 90 | 180 | 270;

export interface Sides<T> {
  top: T;
  right: T;
  bottom: T;
  left: T;
}

/**
 * The type name gives the unit of all fields.
 * Nobody sets `unit`. It only makes the compiler refuse a rect or size of another unit.
 */
export interface PointCanvasPx {
  x: number;
  y: number;
  readonly unit?: 'canvasPx';
}
export interface SizeCanvasPx {
  width: number;
  height: number;
  readonly unit?: 'canvasPx';
}
export interface RectCanvasPx {
  x: number;
  y: number;
  width: number;
  height: number;
  readonly unit?: 'canvasPx';
}
export interface SizePhotoPx {
  width: number;
  height: number;
  readonly unit?: 'photoPx';
}
export interface RectLayoutFraction {
  x: number;
  y: number;
  width: number;
  height: number;
  readonly unit?: 'layoutFraction';
}
/** All four fields count in sheet widths, also y and height. */
export interface RectSheetWidthFraction {
  x: number;
  y: number;
  width: number;
  height: number;
  readonly unit?: 'sheetWidthFraction';
}

export interface PhotoTransform {
  offsetXCellFraction: number;
  offsetYCellFraction: number;
  zoomRatio: number;
  rotationDeg: RotationDeg;
  isFlippedHorizontally: boolean;
  isFlippedVertically: boolean;
  fitMode: FitMode;
}
export interface Cell extends PhotoTransform {
  photoId: PhotoId | null;
}
export interface Sheet {
  id: SheetId;
  layoutId: LayoutId;
  cells: readonly Cell[];
}

export interface SheetStyle {
  paperSizeId: PaperSizeId;
  isLandscape: boolean;
  marginPercent: Sides<number>;
  spacingPercent: number;
  cornerRadiusPercent: number;
  backgroundColor: string;
  defaultFitMode: FitMode;
  isBorderlessPrint: boolean;
}
export type AdjustmentId =
  'contrast' | 'brightness' | 'blackPoint' | 'saturation' | 'warmth' | 'tint';
/** Each level goes from -100 to 100. It has no unit. */
export type Adjustments = Readonly<Record<AdjustmentId, number>>;

export interface Project {
  sheets: readonly Sheet[];
  currentSheetIndex: number;
  sheetStyle: SheetStyle;
  adjustments: Adjustments;
}

export interface Photo {
  id: PhotoId;
  fileName: string;
  status: 'loading' | 'ready';
  /** null while the file loads. The file itself can be some pixels larger. All geometry uses this size. */
  sizePhotoPx: SizePhotoPx | null;
  /** null while the file loads, or when only the thumbnail survived. */
  file: Blob | null;
  thumbnailUrl: string | null;
}
/** Gives drawing code a picture for a Photo: preview, thumbnail, or full size. */
export interface PhotoSource {
  getPhoto(photoId: PhotoId): Photo | undefined;
  getImage(photoId: PhotoId): CanvasImageSource | null;
}

export interface EdgeAllowance {
  sidesMm: Sides<number>;
  isMeasured: boolean;
}

export interface Template {
  id: TemplateId;
  name: string;
  layoutId: LayoutId;
  sheetStyle: SheetStyle;
  adjustments: Adjustments;
  /**
   * Empty in both Built-in Templates. Then each Cell gets the Fit Mode of the Template.
   * A Cell whose Fit Mode changes also goes back to Zoom 1 and Offset 0. The rest stays.
   */
  photoTransforms: readonly PhotoTransform[];
  isBuiltIn: boolean;
  isEdited: boolean;
  /** ISO 8601. Never shown. Kept so that a save does not lose it. null in the original Built-in Templates. */
  updatedAt: string | null;
}
