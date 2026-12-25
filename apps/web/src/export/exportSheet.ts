import {
  getPaperSize,
  getHeightToWidthRatio,
  getPaperWidthMm,
} from '../domain/paper.ts';
import type {
  Project,
  PhotoSource,
  Sheet,
  SheetStyle,
} from '../domain/types.ts';
import { drawSheet, type SheetDrawInput } from '../drawing/drawSheet.ts';
import { getPrintArea } from '../geometry/sheetGeometry.ts';

export type ExportFormat = 'jpg' | 'png';
export interface ExportSize {
  widthCanvasPx: number;
  heightCanvasPx: number;
  fileDpi: 300 | 600;
  label: string;
}
export interface ExportSettings {
  size: ExportSize;
  format: ExportFormat;
}

/** For both test sheets too. */
export const JPEG_QUALITY = 0.95;

/** Two sizes: Standard or 300 dpi, and Double or 600 dpi. */
export function getExportSizes(
  sheetStyle: SheetStyle,
): readonly [ExportSize, ExportSize] {
  const paper = getPaperSize(sheetStyle.paperSizeId);
  const { isLandscape } = sheetStyle;
  // Story has no real paper: its size is a pixel count, not millimetres at a dpi.
  const storyWidthCanvasPx = paper.portraitExportWidthCanvasPx;
  const standardWidthCanvasPx = storyWidthCanvasPx
    ? storyWidthCanvasPx * (isLandscape ? 16 / 9 : 1)
    : Math.round((getPaperWidthMm(sheetStyle) / 25.4) * 300);
  const paperText = storyWidthCanvasPx
    ? paper.ratioLabel
    : paper.name + (isLandscape ? ' landscape' : '');
  const createSize = (
    unroundedWidthCanvasPx: number,
    fileDpi: 300 | 600,
    sizeName: string,
  ): ExportSize => {
    const widthCanvasPx = Math.round(unroundedWidthCanvasPx);
    const heightCanvasPx = Math.round(
      widthCanvasPx * getHeightToWidthRatio(sheetStyle),
    );
    return {
      widthCanvasPx,
      heightCanvasPx,
      fileDpi,
      label: `${widthCanvasPx} × ${heightCanvasPx} px (${paperText}, ${sizeName})`,
    };
  };
  return [
    createSize(
      standardWidthCanvasPx,
      300,
      storyWidthCanvasPx ? 'Standard' : '300 dpi',
    ),
    createSize(
      standardWidthCanvasPx * 2,
      600,
      storyWidthCanvasPx ? 'Double' : '600 dpi',
    ),
  ];
}

/** Sheets with at least one loaded Photo. */
export function getExportableSheets(
  project: Project,
  photos: PhotoSource,
): readonly Sheet[] {
  return project.sheets.filter((sheet) =>
    sheet.cells.some(
      (cell) =>
        cell.photoId !== null &&
        photos.getPhoto(cell.photoId)?.status === 'ready',
    ),
  );
}

/** JPEG quality is 0.95. input.photos must give full-size images. The caller writes clampedSheet to the store. */
export async function exportSheet(
  input: SheetDrawInput,
  settings: ExportSettings,
): Promise<{ file: Blob; clampedSheet: Sheet }> {
  const { size, format } = settings;
  const canvas = document.createElement('canvas');
  canvas.width = size.widthCanvasPx;
  canvas.height = size.heightCanvasPx;
  const printArea = getPrintArea(canvas, input.sheetStyle, input.edgeAllowance);
  const clampedSheet = drawSheet(canvas, input, printArea);
  const image = await encodeAndFreeCanvas(
    canvas,
    format === 'jpg' ? 'image/jpeg' : 'image/png',
  );
  const file = format === 'jpg' ? await setJpegDpi(image, size.fileDpi) : image;
  return { file, clampedSheet };
}

export async function encodeAndFreeCanvas(
  canvas: HTMLCanvasElement,
  type: 'image/jpeg' | 'image/png',
): Promise<Blob> {
  const file = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, type, JPEG_QUALITY),
  );
  // Frees the memory of the canvas early.
  canvas.width = canvas.height = 1;
  if (!file) throw new Error('The browser could not make the image file');
  return file;
}

export async function setJpegDpi(jpegFile: Blob, dpi: number): Promise<Blob> {
  const bytes = new Uint8Array(await jpegFile.arrayBuffer());
  // Writes only into a JFIF header. Without one, these bytes mean something else.
  if (String.fromCharCode(...bytes.subarray(6, 10)) === 'JFIF') {
    bytes[13] = 1; // the unit of the two densities is dots per inch
    bytes[14] = bytes[16] = dpi >> 8;
    bytes[15] = bytes[17] = dpi & 255;
  }
  return new Blob([bytes], { type: 'image/jpeg' });
}
