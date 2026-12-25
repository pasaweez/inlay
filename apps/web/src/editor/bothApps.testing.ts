// The old app and the new Editor side by side, each on its own canvas of the same size.
// The new side also does what the UI of the new app will do around the Editor.
import { vi } from 'vitest';
import { createSheet } from '../domain/project.ts';
import { getHeightToWidthRatio } from '../domain/paper.ts';
import type { Project } from '../domain/types.ts';
import { drawSheet } from '../drawing/drawSheet.ts';
import { toSavedProject } from '../storage/legacyFormat.ts';
import { createEditor, type Editor, type ToastAction } from './createEditor.ts';
import {
  FakeCanvas,
  FakeElement,
  installFakeBrowser,
  STAGE_SIZE_CSS_PX,
} from './fakeBrowser.testing.ts';
import { startOldApp, type OldApp, type OldProject } from './oldApp.testing.ts';

// The paddings, the gap, and the "Hold for original" button of the old Stage.
const PADDING_CSS_PX = 48;
const BUTTON_AND_GAP_CSS_PX = 60;

export function createFakeStage(getEditor: () => Editor) {
  const box = new FakeElement();
  const canvas = new FakeCanvas(box);
  const calls = { emptyCellTaps: [] as number[], slides: [] as string[] };
  const parts = {
    canvas: canvas as unknown as HTMLCanvasElement,
    resizeSheetToStage() {
      const { sheetStyle } = getEditor().store.getState().project;
      const ratio = getHeightToWidthRatio(sheetStyle);
      const { width, height } = STAGE_SIZE_CSS_PX;
      const boxWidth = Math.max(
        120,
        Math.floor(
          Math.min(
            width - PADDING_CSS_PX,
            (height - PADDING_CSS_PX - BUTTON_AND_GAP_CSS_PX) / ratio,
          ),
        ),
      );
      box.style.width = `${boxWidth}px`;
      box.style.height = `${Math.round(boxWidth * ratio)}px`;
      const canvasWidth = Math.min(1000, boxWidth);
      return {
        width: canvasWidth,
        height: Math.round(canvasWidth * ratio),
      };
    },
    playSheetSlide: (direction: string) => void calls.slides.push(direction),
    onEmptyCellTap: (cellIndex: number) =>
      void calls.emptyCellTaps.push(cellIndex),
  };
  return { canvas, parts, calls };
}

/**
 * The Sheet Strip of the new UI clamps through applyClampedSheet(). Here it draws at the moments
 * the old strip draws, because drawing clamps and so the timing decides some Offsets.
 */
function drawThumbnails(editor: Editor) {
  const { project } = editor.store.getState();
  if (project.sheets.length < 2) return;
  const canvasWidth = 68;
  const canvasHeight = Math.round(
    canvasWidth * getHeightToWidthRatio(project.sheetStyle),
  );
  for (const sheet of project.sheets) {
    const canvas = Object.assign(new FakeElement('CANVAS'), {
      width: canvasWidth,
      height: canvasHeight,
    });
    const clamped = drawSheet(
      canvas as unknown as HTMLCanvasElement,
      {
        sheet,
        sheetStyle: project.sheetStyle,
        adjustments: project.adjustments,
        edgeAllowance: editor.getEdgeAllowance(),
        photos: editor.photoLibrary.thumbnailSource,
      },
      null,
    );
    editor.store.applyClampedSheet(sheet, clamped);
  }
}

export function startNewEditor() {
  const toasts: string[] = [];
  const toastActions: (ToastAction | undefined)[] = [];
  const top = { isOpen: false, hasDialog: false };
  const editor: Editor = createEditor({
    showToast(message, action) {
      toasts.push(message);
      toastActions.push(action);
    },
    closeTopLayer: () => top.isOpen,
    hasOpenDialog: () => top.hasDialog,
  });
  const stage = createFakeStage(() => editor);
  const detach = editor.attachStage(stage.parts);
  return { editor, toasts, toastActions, top, stage, detach };
}

export async function startBothApps(isMotionReduced: boolean) {
  const browser = installFakeBrowser();
  browser.motion.isReduced = isMotionReduced;
  // The old app can draw before the new Editor exists.
  // oxlint-disable-next-line prefer-const
  let fresh: ReturnType<typeof startNewEditor> | undefined;
  const old: OldApp = startOldApp(() => {
    if (fresh) drawThumbnails(fresh.editor);
  });
  fresh = startNewEditor();
  await vi.advanceTimersByTimeAsync(100);
  return { old, fresh, browser };
}
export type BothApps = Awaited<ReturnType<typeof startBothApps>>;

interface Named {
  [otherField: string]: unknown;
  sheets: { id: string; cells: { img: string | null }[] }[];
}

/** Ids are random in both apps: a Sheet gets its position, and a Photo its file name. */
function nameIds(project: Named, getName: (id: string) => string) {
  const copy = JSON.parse(JSON.stringify(project)) as Named;
  copy.sheets.forEach((sheet, index) => {
    sheet.id = `sheet ${index}`;
    for (const cell of sheet.cells)
      if (cell.img !== null) cell.img = getName(cell.img);
  });
  return copy;
}

export function readOldState({ old }: BothApps) {
  const { app } = old;
  const { sheets, cur, style, adj } = app.P;
  return {
    project: nameIds(
      { sheets, cur, style, adj },
      (id) => app.images.get(id)?.name ?? 'missing',
    ),
    selectedCellIndex: app.sel < 0 ? null : app.sel,
    tab: app.tab,
    isSwapMode: app.swapMode,
    canUndo: app.hi > 0,
    canRedo: app.hi < app.hist.length - 1,
    guideCount: app.guides.length,
    canvasSize: [app.cv.width, app.cv.height],
  };
}

export function readNewState({ fresh }: BothApps) {
  const { editor } = fresh;
  const state = editor.store.getState();
  const saved = toSavedProject(state.project) as Named & { version?: number };
  delete saved.version;
  const size = editor.getCanvasSize();
  return {
    project: nameIds(
      saved,
      (id) => editor.photoLibrary.getPhoto(id)?.fileName ?? 'missing',
    ),
    selectedCellIndex: state.selectedCellIndex,
    tab: state.isEditingPhoto ? 'cell' : state.activeTab,
    isSwapMode: state.isSwapMode,
    canUndo: state.canUndo,
    canRedo: state.canRedo,
    guideCount: editor.getSnapGuideCount(),
    canvasSize: [size.width, size.height],
  };
}

export function createProjectWithSheets(project: Project, count: number) {
  return {
    ...project,
    sheets: Array.from({ length: count }, () => createSheet('g4', 'fill')),
  };
}
