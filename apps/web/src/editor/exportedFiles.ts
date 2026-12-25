// Keeps the last exported file of each Sheet, so that the same Sheet is not drawn twice.
import type {
  EdgeAllowance,
  PhotoSource,
  Project,
  Sheet,
  SheetId,
} from '../domain/types.ts';
import { exportSheet, type ExportSettings } from '../export/exportSheet.ts';
import { hasEqualContent } from './editorStore.ts';

export interface ExportedFiles {
  getFile(sheet: Sheet, settings: ExportSettings): Promise<Blob>;
  clear(): void;
}

export function createExportedFiles(options: {
  getProject: () => Project;
  getEdgeAllowance: () => EdgeAllowance;
  openFullSizeSource: (
    photoIds: readonly string[],
  ) => Promise<PhotoSource & { close(): void }>;
  onSheetClamped: (drawnSheet: Sheet, clampedSheet: Sheet) => void;
}): ExportedFiles {
  const files = new Map<SheetId, { content: unknown; file: Blob }>();

  async function getFile(
    sheet: Sheet,
    settings: ExportSettings,
  ): Promise<Blob> {
    // Read once, so that the file and its content key belong together.
    const { sheetStyle, adjustments } = options.getProject();
    const edgeAllowance = options.getEdgeAllowance();
    // The Edge Allowance changes the file only for Borderless Print, which is 4x6 in only.
    const isBorderless =
      sheetStyle.isBorderlessPrint && sheetStyle.paperSizeId === '4x6in';
    const getContent = (drawnSheet: Sheet) => [
      drawnSheet,
      sheetStyle,
      adjustments,
      settings.size.widthCanvasPx,
      settings.size.fileDpi,
      settings.format,
      isBorderless ? edgeAllowance : null,
    ];
    const kept = files.get(sheet.id);
    if (kept && hasEqualContent(kept.content, getContent(sheet)))
      return kept.file;

    const photos = await options.openFullSizeSource(
      sheet.cells.flatMap((cell) => (cell.photoId ? [cell.photoId] : [])),
    );
    try {
      const { file, clampedSheet } = await exportSheet(
        { sheet, sheetStyle, adjustments, edgeAllowance, photos },
        settings,
      );
      options.onSheetClamped(sheet, clampedSheet);
      // Kept under the clamped Sheet, which is the one that the Project now has.
      files.set(sheet.id, { content: getContent(clampedSheet), file });
      return file;
    } finally {
      photos.close();
    }
  }

  return { getFile, clear: () => files.clear() };
}
