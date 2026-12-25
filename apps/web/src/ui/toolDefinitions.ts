// The names, icons, and value texts of the tools.
import {
  ArrowLeftRight,
  Blend,
  Columns2,
  Contrast,
  Crosshair,
  Droplet,
  Frame,
  Images,
  LayoutGrid,
  LayoutTemplate,
  Moon,
  MoveHorizontal,
  MoveVertical,
  Palette,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  Scan,
  SlidersHorizontal,
  Square,
  SquareDashed,
  Sun,
  Thermometer,
  ZoomIn,
  type LucideIcon,
} from 'lucide-react';
import { NEW_PROJECT_SHEET_STYLE } from '../domain/catalog.ts';
import {
  getPaperWidthMm,
  mmToSheetPercent,
  sheetPercentToMm,
} from '../domain/paper.ts';
import type { AdjustmentId, Cell, Project, Sides } from '../domain/types.ts';
import type {
  FrameToolId,
  MarginSidesId,
  PhotoToolId,
  TabId,
} from '../editor/editorStore.ts';
import type { AlignTarget } from '../geometry/photoGeometry.ts';
import {
  formatLevel,
  formatMm,
  formatPaperRatio,
  formatZoomPercent,
} from './formatValues.ts';
import type { RulerProps } from './Ruler.tsx';

interface Tool<Id> {
  id: Id;
  name: string;
  icon: LucideIcon;
}

export const TABS: readonly Tool<TabId>[] = [
  { id: 'layout', name: 'Layout', icon: LayoutTemplate },
  { id: 'frame', name: 'Frame', icon: Frame },
  { id: 'adjust', name: 'Adjust', icon: SlidersHorizontal },
  { id: 'photos', name: 'Photos', icon: Images },
];

export const FRAME_TOOLS: readonly Tool<FrameToolId>[] = [
  { id: 'margin', name: 'Margin', icon: SquareDashed },
  { id: 'spacing', name: 'Spacing', icon: Columns2 },
  { id: 'cornerRadius', name: 'Corners', icon: Scan },
  { id: 'background', name: 'Background', icon: Palette },
];

export const ADJUSTMENT_TOOLS: readonly Tool<AdjustmentId>[] = [
  { id: 'contrast', name: 'Contrast', icon: Contrast },
  { id: 'brightness', name: 'Brightness', icon: Sun },
  { id: 'blackPoint', name: 'Black point', icon: Moon },
  { id: 'saturation', name: 'Saturation', icon: Droplet },
  { id: 'warmth', name: 'Warmth', icon: Thermometer },
  { id: 'tint', name: 'Tint', icon: Blend },
];

export const PHOTO_TOOLS: readonly Tool<PhotoToolId | 'swap'>[] = [
  { id: 'zoom', name: 'Zoom', icon: ZoomIn },
  { id: 'fit', name: 'Fit', icon: Scan },
  { id: 'center', name: 'Center', icon: Crosshair },
  { id: 'align', name: 'Align', icon: LayoutGrid },
  { id: 'swap', name: 'Swap', icon: ArrowLeftRight },
];

export interface MarginSides extends Tool<MarginSidesId> {
  sides: readonly (keyof Sides<number>)[];
}

const marginSides = (
  id: MarginSidesId,
  name: string,
  icon: LucideIcon,
  ...sides: (keyof Sides<number>)[]
): MarginSides => ({ id, name, icon, sides });

export const MARGIN_SIDES: readonly MarginSides[] = [
  marginSides('all', 'All sides', Square, 'top', 'right', 'bottom', 'left'),
  marginSides('topAndBottom', 'Top and bottom', MoveVertical, 'top', 'bottom'),
  marginSides(
    'leftAndRight',
    'Left and right',
    MoveHorizontal,
    'left',
    'right',
  ),
  marginSides('top', 'Top', PanelTop, 'top'),
  marginSides('bottom', 'Bottom', PanelBottom, 'bottom'),
  marginSides('left', 'Left', PanelLeft, 'left'),
  marginSides('right', 'Right', PanelRight, 'right'),
];

export function getMarginSides(marginSidesId: MarginSidesId): MarginSides {
  return (
    MARGIN_SIDES.find((candidate) => candidate.id === marginSidesId) ??
    MARGIN_SIDES[0]
  );
}

export const BACKGROUND_SWATCHES: readonly { color: string; name: string }[] = [
  { color: '#ffffff', name: 'White' },
  { color: '#f3efe6', name: 'Cream' },
  { color: '#d9d6cf', name: 'Stone' },
  { color: '#1b1b1e', name: 'Black' },
  { color: '#e8e4f3', name: 'Lilac' },
  { color: '#f3e0da', name: 'Blush' },
];

/** The dot of each button is at this column and row of a 3 × 3 grid. */
export const ALIGN_BUTTONS: readonly {
  target: AlignTarget;
  name: string;
  column: 0 | 1 | 2;
  row: 0 | 1 | 2;
}[] = [
  { target: 'topLeft', name: 'Top left', column: 0, row: 0 },
  { target: 'top', name: 'Top', column: 1, row: 0 },
  { target: 'topRight', name: 'Top right', column: 2, row: 0 },
  { target: 'left', name: 'Left', column: 0, row: 1 },
  { target: 'center', name: 'Center', column: 1, row: 1 },
  { target: 'right', name: 'Right', column: 2, row: 1 },
  { target: 'bottomLeft', name: 'Bottom left', column: 0, row: 2 },
  { target: 'bottom', name: 'Bottom', column: 1, row: 2 },
  { target: 'bottomRight', name: 'Bottom right', column: 2, row: 2 },
];

export const EDGE_FIELDS: readonly {
  side: keyof Sides<number>;
  name: string;
}[] = [
  { side: 'top', name: 'Top' },
  { side: 'bottom', name: 'Bottom' },
  { side: 'left', name: 'Left' },
  { side: 'right', name: 'Right' },
];

// The old app keeps the 4×6 step for every paper, so its buttons stick on the others.
export const getFrameRulerStepPercent = (paperWidthMm: number) =>
  mmToSheetPercent(0.1, paperWidthMm);

export const labelledMmToPercent = (
  valuesMm: readonly number[],
  paperWidthMm: number,
) => valuesMm.map((valueMm) => mmToSheetPercent(valueMm, paperWidthMm));

export const mmTypedInput = (
  paperWidthMm: number,
): RulerProps['typedInput'] => ({
  unitLabel: 'mm',
  decimalCount: 1,
  buttonStep: 0.5,
  toTyped: (valuePercent) => sheetPercentToMm(valuePercent, paperWidthMm),
  fromTyped: (valueMm) => mmToSheetPercent(valueMm, paperWidthMm),
});

export interface ToolKeyValue {
  text: string;
  /** Shown in the brand color: the value is not the default. */
  isChanged: boolean;
}

export const NO_VALUE: ToolKeyValue = { text: '', isChanged: false };

export function getFrameKeyValue(
  frameTool: FrameToolId,
  { sheetStyle }: Project,
): ToolKeyValue {
  const paperWidthMm = getPaperWidthMm(sheetStyle);
  const defaults = NEW_PROJECT_SHEET_STYLE;
  if (frameTool === 'background') {
    const { backgroundColor } = sheetStyle;
    const swatch = BACKGROUND_SWATCHES.find(
      (candidate) => candidate.color === backgroundColor,
    );
    return {
      text: swatch?.name ?? backgroundColor.toUpperCase(),
      isChanged: backgroundColor !== defaults.backgroundColor,
    };
  }
  if (frameTool === 'margin') {
    const { top, right, bottom, left } = sheetStyle.marginPercent;
    const isSame = [right, bottom, left].every((value) => value === top);
    return {
      text: isSame ? formatMm(top, paperWidthMm) : 'Mixed',
      isChanged: !isSame || top !== defaults.marginPercent.top,
    };
  }
  const field =
    frameTool === 'spacing' ? 'spacingPercent' : 'cornerRadiusPercent';
  return {
    text: formatMm(sheetStyle[field], paperWidthMm),
    isChanged: sheetStyle[field] !== defaults[field],
  };
}

/** The value of the Paper Size, which counts as changed when it is not 4×6 portrait. */
export function getPaperKeyValue({ sheetStyle }: Project): ToolKeyValue {
  const { paperSizeId, isLandscape } = sheetStyle;
  return {
    text: formatPaperRatio(paperSizeId, isLandscape),
    isChanged: paperSizeId !== '4x6in' || isLandscape,
  };
}

export function getAdjustmentKeyValue(level: number): ToolKeyValue {
  return { text: formatLevel(level), isChanged: level !== 0 };
}

export function getPhotoKeyValue(
  photoTool: PhotoToolId | 'swap',
  cell: Cell | undefined,
): ToolKeyValue {
  if (!cell) return NO_VALUE;
  if (photoTool === 'zoom')
    return {
      text: formatZoomPercent(cell.zoomRatio * 100),
      isChanged: cell.zoomRatio !== 1,
    };
  if (photoTool === 'fit')
    return {
      text: cell.fitMode === 'fit' ? 'Whole' : 'Fill',
      isChanged: false,
    };
  return NO_VALUE;
}
