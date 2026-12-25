// What the buttons of the Export dialog do, apart from their own looks.
import { getCurrentSheet } from '../domain/project.ts';
import type { Sheet } from '../domain/types.ts';
import type { Editor } from '../editor/createEditor.ts';
import {
  getExportableSheets,
  type ExportSettings,
} from '../export/exportSheet.ts';
import {
  createZipFile,
  getExportFileName,
  getZipEntryName,
  saveFile,
} from '../export/saveFile.ts';
import { viewerStore } from './openLayers.ts';
import { setExportProgress } from './ProgressChip.tsx';
import { showToast } from './Toast.tsx';

const NO_PHOTO_MESSAGE = 'Add a photo first.';

export async function saveCurrentSheet(
  editor: Editor,
  settings: ExportSettings,
): Promise<void> {
  const { project } = editor.store.getState();
  if (!getExportableSheets(project, editor.photoLibrary.previewSource).length)
    return showToast(NO_PHOTO_MESSAGE);
  try {
    setExportProgress('Exporting');
    const file = await editor.getExportedFile(
      getCurrentSheet(project),
      settings,
    );
    setExportProgress('');
    saveFile(file, getExportFileName(new Date(), settings.format));
  } finally {
    setExportProgress('');
  }
}

export async function showSheet(
  editor: Editor,
  sheets: readonly Sheet[],
  index: number,
  settings: ExportSettings,
): Promise<void> {
  setExportProgress('Exporting');
  const file = await editor.getExportedFile(sheets[index], settings);
  setExportProgress('');
  viewerStore.set({ kind: 'sheets', sheets, index, file, settings });
}

export function openCurrentSheet(
  editor: Editor,
  settings: ExportSettings,
): Promise<void> | void {
  const sheet = getCurrentSheet(editor.store.getState().project);
  // A Photo that is still loading counts here.
  if (!sheet.cells.some((cell) => cell.photoId))
    return showToast(NO_PHOTO_MESSAGE);
  return showSheet(editor, [sheet], 0, settings);
}

export async function saveZip(
  editor: Editor,
  sheets: readonly Sheet[],
  settings: ExportSettings,
): Promise<void> {
  try {
    const files = new Map<string, Blob>();
    for (const [index, sheet] of sheets.entries()) {
      setExportProgress(`Exporting ${index + 1} of ${sheets.length}`);
      const file = await editor.getExportedFile(sheet, settings);
      files.set(getZipEntryName(settings.format, index + 1), file);
    }
    setExportProgress('Making ZIP');
    const zip = await createZipFile(files);
    setExportProgress('');
    saveFile(zip, getExportFileName(new Date(), 'zip'));
  } finally {
    setExportProgress('');
  }
}

export async function showTestSheet(create: () => Promise<Blob>) {
  viewerStore.set({ kind: 'testSheet', file: await create() });
}
