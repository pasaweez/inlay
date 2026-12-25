import JSZip from 'jszip';
import type { ExportFormat } from './exportSheet.ts';

// The browser reads the address after click() returns, and does not say when it is done.
const DOWNLOAD_ADDRESS_LIFETIME_MS = 40_000;

/** Starts a normal browser download. The browser does not tell the page if the user canceled it. */
export function saveFile(file: Blob, fileName: string): void {
  const address = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = address;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(address), DOWNLOAD_ADDRESS_LIFETIME_MS);
}

export function canShareFiles(): boolean {
  // canShare() answers for the data that it gets, so give it a file.
  try {
    const probe = new File([new Blob(['x'], { type: 'image/jpeg' })], 't.jpg', {
      type: 'image/jpeg',
    });
    return !!navigator.canShare && navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

/** Must be called directly from a tap. */
export async function shareFiles(
  files: readonly File[],
): Promise<'shared' | 'canceled' | 'failed'> {
  // No await before share(): the browser opens the dialog only directly after a tap.
  try {
    await navigator.share({ files: [...files] });
    return 'shared';
  } catch (error) {
    const isClosedByUser =
      error instanceof Error && error.name === 'AbortError';
    return isClosedByUser ? 'canceled' : 'failed';
  }
}

export function createZipFile(files: ReadonlyMap<string, Blob>): Promise<Blob> {
  const zip = new JSZip();
  for (const [fileName, file] of files) zip.file(fileName, file);
  return zip.generateAsync({ type: 'blob' });
}

/** inlay-YYYYMMDD-HHMM.jpg, or inlay-YYYYMMDD-HHMM-01.jpg with a number. */
export function getExportFileName(
  date: Date,
  format: ExportFormat | 'zip',
  sheetNumber?: number,
): string {
  const day = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  const time = `${pad(date.getHours())}${pad(date.getMinutes())}`;
  const number = sheetNumber === undefined ? '' : `-${pad(sheetNumber)}`;
  return `inlay-${day}-${time}${number}.${format}`;
}

/** inlay-01.jpg. The files inside a ZIP have no date. */
export function getZipEntryName(
  format: ExportFormat,
  sheetNumber: number,
): string {
  return `inlay-${pad(sheetNumber)}.${format}`;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}
