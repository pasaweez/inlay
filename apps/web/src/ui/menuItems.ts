// What each menu offers. No markup: Menu.tsx draws these.
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eraser,
  FilePlus,
  FlipVertical2,
  ImagePlus,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { BUILT_IN_TEMPLATES } from '../domain/catalog.ts';
import { createId, getCurrentSheet, hasPhotos } from '../domain/project.ts';
import type { Template } from '../domain/types.ts';
import type { Editor } from '../editor/createEditor.ts';
import { openDialog, openMenu } from './openLayers.ts';
import { openPhotoPicker } from './photoPicker.ts';
import { showToast } from './Toast.tsx';

export type MenuItem =
  | {
      icon: LucideIcon;
      label: string;
      run: () => void;
      isDisabled?: boolean;
      isDanger?: boolean;
    }
  | 'separator';

export const CANNOT_SAVE_TEMPLATE_MESSAGE =
  "This browser can't save templates.";

function getSheetItems({ store, actions }: Editor) {
  const sheet = getCurrentSheet(store.getState().project);
  return {
    duplicate: {
      icon: Copy,
      label: 'Duplicate sheet',
      run: actions.duplicateSheet,
    },
    clear: {
      icon: Eraser,
      label: 'Clear sheet',
      run: actions.clearSheet,
      isDisabled: !hasPhotos(sheet),
    },
  };
}

/** The menu of the Current Sheet in the Sheet Strip. */
export function getSheetMenuItems(editor: Editor): MenuItem[] {
  const { store, actions } = editor;
  const { sheets, currentSheetIndex } = store.getState().project;
  const { duplicate, clear } = getSheetItems(editor);
  return [
    duplicate,
    clear,
    {
      icon: ChevronLeft,
      label: 'Move left',
      run: () => actions.moveSheet('left'),
      isDisabled: currentSheetIndex === 0,
    },
    {
      icon: ChevronRight,
      label: 'Move right',
      run: () => actions.moveSheet('right'),
      isDisabled: currentSheetIndex === sheets.length - 1,
    },
    'separator',
    {
      icon: Trash2,
      label: 'Delete sheet',
      run: actions.deleteSheet,
      isDanger: true,
    },
  ];
}

/** "More" in the top bar. New project asks a second time, in the same place. */
export function getMainMenuItems(editor: Editor, anchor: Element): MenuItem[] {
  const { actions } = editor;
  const { duplicate, clear } = getSheetItems(editor);
  const confirmNewProject: MenuItem = {
    icon: Trash2,
    label: 'Clear all sheets and photos',
    run: () => void actions.startNewProject(),
    isDanger: true,
  };
  return [
    {
      icon: Bookmark,
      label: 'Templates',
      run: () => openDialog('templates'),
    },
    { icon: Plus, label: 'Add sheet', run: actions.addSheet },
    duplicate,
    clear,
    'separator',
    {
      icon: FilePlus,
      label: 'New project',
      run: () => openMenu(anchor, [confirmNewProject]),
    },
  ];
}

/** "More" in Photo Editing. */
export function getPhotoMenuItems(editor: Editor): MenuItem[] {
  const { store, actions } = editor;
  const cellIndex = () => store.getState().selectedCellIndex ?? 0;
  return [
    {
      icon: ImagePlus,
      label: 'Replace photo',
      run: () => openPhotoPicker(cellIndex(), true),
    },
    {
      icon: FlipVertical2,
      label: 'Flip vertical',
      run: () => actions.flipPhoto('vertical'),
    },
    'separator',
    {
      icon: Trash2,
      label: 'Remove photo',
      // removePhoto() also ends the selection.
      run: () => actions.removePhoto(cellIndex()),
      isDanger: true,
    },
  ];
}

interface TemplateMenuOptions {
  onRename: () => void;
  /** The list must be read again. */
  onChanged: () => void;
}

export function getTemplateMenuItems(
  { actions, templateLibrary }: Editor,
  template: Template,
  { onRename, onChanged }: TemplateMenuOptions,
): MenuItem[] {
  const save = (changed: Template) => {
    const isSaved = templateLibrary.saveTemplate(changed);
    if (isSaved) onChanged();
    else showToast(CANNOT_SAVE_TEMPLATE_MESSAGE);
    return isSaved;
  };
  const remove = () => {
    if (!templateLibrary.removeTemplate(template.id))
      showToast(CANNOT_SAVE_TEMPLATE_MESSAGE);
    onChanged();
  };
  const update = () => {
    if (!actions.saveTemplateFromSheet(template.name, template.id))
      return showToast(CANNOT_SAVE_TEMPLATE_MESSAGE);
    onChanged();
    showToast(`${template.name} updated`, {
      label: 'Undo',
      // A Built-in Template with no edit goes back to its original by removal.
      run: () =>
        template.isBuiltIn && !template.isEdited ? remove() : save(template),
    });
  };
  const duplicate = () => {
    const copy = {
      ...template,
      id: createId('t'),
      name: `${template.name} copy`,
      isBuiltIn: false,
      isEdited: false,
    };
    if (save(copy)) showToast('Template duplicated');
  };
  const builtIn = BUILT_IN_TEMPLATES.find(({ id }) => id === template.id);
  const last: MenuItem = builtIn
    ? {
        icon: RotateCcw,
        label: 'Reset to default',
        run: () => {
          remove();
          showToast(`${builtIn.name} reset`);
        },
        isDisabled: !template.isEdited,
      }
    : {
        icon: Trash2,
        label: 'Delete',
        run: () => {
          remove();
          showToast('Template deleted', {
            label: 'Undo',
            run: () => save(template),
          });
        },
        isDanger: true,
      };
  return [
    { icon: RefreshCw, label: 'Update from this sheet', run: update },
    { icon: Pencil, label: 'Rename', run: onRename },
    { icon: Copy, label: 'Duplicate', run: duplicate },
    'separator',
    last,
  ];
}
