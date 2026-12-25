import type { Editor } from '../editor/createEditor.ts';
import { createColorTestSheet } from '../export/testSheets.ts';

/** The Color Test Sheet compares the screen with the Adjustments of the print Template. */
export function createPrintColorTestSheet({
  templateLibrary,
}: Editor): Promise<Blob> {
  const template = templateLibrary
    .getTemplates()
    .find(({ id }) => id === 'print4')!;
  return createColorTestSheet(template.name, template.adjustments, new Date());
}
