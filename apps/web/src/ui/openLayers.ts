// Which menu, Image Viewer, and Dialogs are open. Escape closes one of them at a time.
import type { Sheet } from '../domain/types.ts';
import type { ExportSettings } from '../export/exportSheet.ts';
import { createValueStore } from './createValueStore.ts';
import type { MenuItem } from './menuItems.ts';

export type DialogId =
  'export' | 'edgeAllowance' | 'sheetOverview' | 'templates';

export interface MenuRequest {
  /** Goes up with each request, so that a second menu in the same place plays its motion again. */
  requestNumber: number;
  anchor: Element;
  items: readonly MenuItem[];
}

export type ViewerContent =
  | {
      kind: 'sheets';
      sheets: readonly Sheet[];
      index: number;
      file: Blob;
      /** For the arrows, which export the next Sheet. */
      settings: ExportSettings;
    }
  | { kind: 'testSheet'; file: Blob };

export const menuStore = createValueStore<MenuRequest | null>(null);
export const dialogStore = createValueStore<readonly DialogId[]>([]);
export const viewerStore = createValueStore<ViewerContent | null>(null);

let requestNumber = 0;

export function openMenu(anchor: Element, items: readonly MenuItem[]): void {
  requestNumber++;
  menuStore.set({ requestNumber, anchor, items });
}

export const closeMenu = () => menuStore.set(null);

export function openDialog(dialogId: DialogId): void {
  dialogStore.set((open) => [
    ...open.filter((id) => id !== dialogId),
    dialogId,
  ]);
}

export function closeDialog(dialogId: DialogId): void {
  dialogStore.set((open) => open.filter((id) => id !== dialogId));
}

export const closeViewer = () => viewerStore.set(null);

/** Closes the menu, or the Image Viewer, or the top Dialog. False when nothing was open. */
export function closeTopLayer(): boolean {
  if (menuStore.get()) closeMenu();
  else if (viewerStore.get()) closeViewer();
  else if (dialogStore.get().length > 0) closeDialog(dialogStore.get().at(-1)!);
  else return false;
  return true;
}

/** Only a Dialog counts. A menu and the Image Viewer do not. */
export const hasOpenDialog = () => dialogStore.get().length > 0;
