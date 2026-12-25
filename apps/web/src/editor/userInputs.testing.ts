// Random user input, sent to the old app and to the new Editor in the same way.
import { vi } from 'vitest';
import { getCurrentSheet } from '../domain/project.ts';
import { getCellRects } from '../geometry/sheetGeometry.ts';
import type { AlignTarget } from '../geometry/photoGeometry.ts';
import type { TabId } from './editorStore.ts';
import type { BothApps } from './bothApps.testing.ts';
import { createFakeFile, FakeElement } from './fakeBrowser.testing.ts';
import { chooseOldMenuItem, clickOld } from './oldApp.testing.ts';

export function createRandom(seed: number) {
  let value = seed;
  const next = () => {
    value = (value * 48271) % 2147483647;
    return value / 2147483647;
  };
  return {
    next,
    below: (count: number) => Math.floor(next() * count),
    pick: <T>(items: readonly T[]) => items[Math.floor(next() * items.length)],
    isTrue: (chance: number) => next() < chance,
  };
}
type Random = ReturnType<typeof createRandom>;

const LAYOUT_IDS = 'g4 one v2 h2 v3 t12 t21 v4 b13 l13 g6 g8 g9 g12 g16'.split(
  ' ',
);
const SHAPES = ['1200x800', '800x1200', '1000x1000', '3000x1000', '4000x3000'];
const ALIGN_TARGETS: [string, AlignTarget][] = [
  ['tl', 'topLeft'],
  ['t', 'top'],
  ['tr', 'topRight'],
  ['l', 'left'],
  ['c', 'center'],
  ['r', 'right'],
  ['bl', 'bottomLeft'],
  ['b', 'bottom'],
  ['br', 'bottomRight'],
  ['ch', 'centerHorizontally'],
  ['cv', 'centerVertically'],
];
const PAPERS = [
  ['4x6', '4x6in'],
  ['5x7', '5x7in'],
  ['sq', '6x6in'],
  ['a4', 'a4'],
  ['story', 'story'],
  ['3x4', '6x8in'],
] as const;

export interface Session extends BothApps {
  random: Random;
  /** The Tool Key that is on during Photo Editing. */
  photoTool: string;
  fileCount: number;
  log: string[];
}

export const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const getState = ({ fresh }: Session) => fresh.editor.store.getState();
const isEditing = (session: Session) => {
  const { app } = session.old;
  if (app.sel < 0) return false;
  const id = app.P.sheets[app.P.cur].cells[app.sel]?.img;
  return Boolean(id) && app.images.get(id!)?.status === 'ready';
};

function createFiles(session: Session, count: number) {
  return Array.from({ length: count }, () => {
    const isBroken = session.random.isTrue(0.06);
    const shape = session.random.pick(SHAPES);
    const name = `${isBroken ? 'broken' : 'p'}${session.fileCount++}-${shape}.jpg`;
    return createFakeFile(name);
  });
}

export async function addPhotos(session: Session, count?: number) {
  const { old, fresh, random } = session;
  const cellCount = old.app.P.sheets[old.app.P.cur].cells.length;
  const cellIndex = random.below(cellCount + 1);
  const files = createFiles(session, count ?? 1 + random.below(5));
  const input = {
    dataset: { ci: String(cellIndex) },
    files,
    value: '',
  };
  (old.query('#cps') as unknown as { onchange(e: unknown): void }).onchange({
    target: { closest: () => input },
  });
  void fresh.editor.actions.addPhotos(files, {
    cellIndex,
    isReplacing: false,
  });
  await wait(100);
}

async function replacePhoto(session: Session) {
  if (session.old.app.tab !== 'cell' || !isEditing(session)) return;
  const { old, fresh } = session;
  const cellIndex = old.app.sel;
  const files = createFiles(session, 1 + session.random.below(2));
  clickOld(old, '.top', 't', 'cellmenu');
  chooseOldMenuItem(old, 'Replace photo');
  (old.query('#file') as unknown as { onchange(e: unknown): void }).onchange({
    target: { files },
  });
  void fresh.editor.actions.addPhotos(files, { cellIndex, isReplacing: true });
  await wait(200);
}

function openTab(session: Session, tab: TabId) {
  const { old, fresh } = session;
  clickOld(old, '#tabs', 'tab', tab);
  if (getState(session).isEditingPhoto) fresh.editor.actions.selectCell(null);
  fresh.editor.store.changeUi({ activeTab: tab });
}

async function addSamples(session: Session) {
  openTab(session, 'photos');
  clickOld(session.old, '#keys', 'k', 'samples');
  void session.fresh.editor.actions.addSamplePhotos();
  await wait(100);
}

function placeFromLibrary(session: Session) {
  openTab(session, 'photos');
  const { old, fresh, random } = session;
  const oldIds = [...old.app.images]
    .filter(([, image]) => image.status === 'ready')
    .map(([id]) => id);
  if (!oldIds.length) return;
  const index = random.below(oldIds.length);
  clickOld(old, '#ctl', 'ph', oldIds[index]);
  fresh.editor.actions.placeLibraryPhoto(
    fresh.editor.photoLibrary.getReadyPhotos()[index].id,
  );
}

function chooseLayout(session: Session) {
  openTab(session, 'layout');
  const layoutId = session.random.pick(LAYOUT_IDS);
  clickOld(session.old, '#keys', 'l', layoutId);
  session.fresh.editor.actions.setLayout(layoutId as 'g4');
}

function choosePaper(session: Session) {
  openTab(session, 'layout');
  const { old, fresh, random } = session;
  if (random.isTrue(0.35)) {
    const isLandscape = random.isTrue(0.5);
    clickOld(old, '#keys', 'or', isLandscape ? 'l' : 'p');
    fresh.editor.actions.setPaper({ isLandscape });
    return;
  }
  const [oldId, paperSizeId] = random.pick(PAPERS);
  clickOld(old, '#keys', 'size', oldId);
  fresh.editor.actions.setPaper({ paperSizeId });
}

/** A change of the Frame by hand, as the Ruler and the color buttons of the UI make it. */
function changeFrame(session: Session) {
  const { old, fresh, random } = session;
  const { store } = fresh.editor;
  const value = random.below(60) / 10;
  if (random.isTrue(0.4)) {
    old.app.P.style.gap = value;
    store.changeProject((project) => ({
      ...project,
      sheetStyle: { ...project.sheetStyle, spacingPercent: value },
    }));
  } else {
    const isBorderlessPrint = random.isTrue(0.5);
    old.app.P.style.bl = isBorderlessPrint;
    store.changeProject((project) => ({
      ...project,
      sheetStyle: { ...project.sheetStyle, isBorderlessPrint },
    }));
  }
  old.app.draw();
  old.app.commit();
  store.commitChange();
}

function getClientPoint(session: Session) {
  const bounds = session.old.app.cv.getBoundingClientRect();
  const { random } = session;
  return {
    clientX: bounds.left + random.next() * bounds.width,
    clientY: bounds.top + random.next() * bounds.height,
  };
}

function sendPointer(
  session: Session,
  type: string,
  event: Record<string, unknown>,
) {
  session.old.app.cv.dispatch(type, event);
  session.fresh.stage.canvas.dispatch(type, event);
}

function movePoint(
  session: Session,
  point: { clientX: number; clientY: number },
) {
  const reach = session.random.pick([3, 12, 60, 400]);
  return {
    clientX: point.clientX + (session.random.next() - 0.5) * reach,
    clientY: point.clientY + (session.random.next() - 0.5) * reach,
  };
}

async function press(session: Session) {
  const { random } = session;
  let point = getClientPoint(session);
  sendPointer(session, 'pointerdown', { pointerId: 1, ...point });
  for (let move = random.below(6); move > 0; move--) {
    if (random.isTrue(0.4)) await wait(random.below(200));
    // Keys can act while the finger is down.
    if (random.isTrue(0.05)) pressKey(session, 'Escape');
    point = movePoint(session, point);
    sendPointer(session, 'pointermove', {
      pointerId: 1,
      altKey: random.isTrue(0.2),
      ...point,
    });
  }
  const type = random.isTrue(0.15) ? 'pointercancel' : 'pointerup';
  sendPointer(session, type, { pointerId: 1, ...point });
}

/** A tap in the middle of a Cell, which is the usual way into Photo Editing. */
function tapCell(session: Session) {
  const { random, fresh, old } = session;
  const { project } = getState(session);
  const sheet = getCurrentSheet(project);
  const rects = getCellRects(
    fresh.editor.getCanvasSize(),
    sheet.layoutId,
    project.sheetStyle,
    fresh.editor.getEdgeAllowance(),
  );
  const rect = rects[random.below(rects.length)];
  const bounds = old.app.cv.getBoundingClientRect();
  const scale = bounds.width / old.app.cv.width;
  const event = {
    pointerId: 1,
    clientX: bounds.left + (rect.x + rect.width / 2) * scale,
    clientY: bounds.top + (rect.y + rect.height / 2) * scale,
  };
  sendPointer(session, 'pointerdown', event);
  sendPointer(session, 'pointerup', event);
}

async function pinch(session: Session) {
  const { random } = session;
  const points = [getClientPoint(session), getClientPoint(session)];
  points.forEach((point, index) =>
    sendPointer(session, 'pointerdown', { pointerId: index, ...point }),
  );
  for (let move = 1 + random.below(5); move > 0; move--) {
    const index = random.below(2);
    points[index] = movePoint(session, points[index]);
    sendPointer(session, 'pointermove', { pointerId: index, ...points[index] });
    if (random.isTrue(0.4)) await wait(random.below(100));
  }
  sendPointer(session, 'pointerup', { pointerId: 0, ...points[0] });
  // The finger that stays goes on with the old Drag.
  if (random.isTrue(0.5)) {
    points[1] = movePoint(session, points[1]);
    sendPointer(session, 'pointermove', { pointerId: 1, ...points[1] });
  }
  sendPointer(session, 'pointerup', { pointerId: 1, ...points[1] });
}

async function turnWheel(session: Session) {
  const { random } = session;
  for (let turn = 1 + random.below(4); turn > 0; turn--) {
    const event = { deltaY: (random.next() - 0.5) * 1200 };
    sendPointer(session, 'wheel', event);
    await wait(random.pick([10, 200, 350]));
  }
}

function pressKey(
  session: Session,
  key: string,
  extra: Record<string, unknown> = {},
) {
  const event = { key, target: {}, ...extra };
  session.old.window.dispatch('keydown', event);
  session.browser.window.dispatch('keydown', event);
}

function useKeyboard(session: Session) {
  const { random } = session;
  const key = random.pick(['Escape', 'z', 'z', 'f', 'F', '\\']);
  pressKey(session, key, {
    ctrlKey: key === 'z',
    shiftKey: key === 'z' && random.isTrue(0.4),
  });
  if (key !== '\\') return;
  session.old.window.dispatch('keyup', { key });
  session.browser.window.dispatch('keyup', { key });
}

function useTopBar(session: Session) {
  const { old, fresh, random } = session;
  const { actions } = fresh.editor;
  if (old.app.tab !== 'cell') {
    const which = random.pick(['undo', 'redo'] as const);
    clickOld(old, '.top', 't', which);
    actions[which]();
    return;
  }
  const which = random.pick(['done', 'flip', 'rotate', 'vertical', 'remove']);
  if (which === 'done') {
    clickOld(old, '.top', 't', 'done');
    actions.selectCell(null);
    return;
  }
  // The other buttons need a Selected Cell.
  if (old.app.sel < 0) return;
  if (which === 'rotate') {
    clickOld(old, '.top', 't', 'rotate');
    actions.rotatePhoto();
  } else if (which === 'flip') {
    clickOld(old, '.top', 't', 'flip');
    actions.flipPhoto('horizontal');
  } else {
    clickOld(old, '.top', 't', 'cellmenu');
    if (which === 'vertical') {
      chooseOldMenuItem(old, 'Flip vertical');
      actions.flipPhoto('vertical');
    } else {
      chooseOldMenuItem(old, 'Remove photo');
      actions.removePhoto(getState(session).selectedCellIndex!);
    }
  }
}

function pressToolKey(session: Session) {
  const { old, fresh, random } = session;
  if (old.app.tab !== 'cell' || old.app.sel < 0) return;
  const tool = random.pick(['zoom', 'fit', 'center', 'align', 'swap', 'swap']);
  clickOld(old, '#keys', 'k', tool);
  // What the Tool Keys of the new UI do.
  if (tool === 'swap')
    fresh.editor.store.changeUi({
      isSwapMode: !getState(session).isSwapMode,
    });
  else {
    session.photoTool = tool;
    fresh.editor.store.changeUi({ isSwapMode: false });
    if (tool === 'center') fresh.editor.actions.centerPhoto();
  }
}

function useToolPanel(session: Session) {
  const { old, fresh, random } = session;
  if (old.app.tab !== 'cell' || !isEditing(session)) return;
  const { actions } = fresh.editor;
  const which = random.pick(['align', 'align', 'fit', 'fitAll']);
  if (which === 'align') {
    const [oldId, target] = random.pick(ALIGN_TARGETS);
    clickOld(old, '#ctl', 'al', oldId);
    actions.alignPhoto(target);
  } else if (which === 'fit') {
    const fitMode = random.pick(['fit', 'fill'] as const);
    clickOld(old, '#ctl', 'fit', fitMode);
    actions.setFitMode(old.app.sel, fitMode);
  } else {
    const { sheets, cur } = old.app.P;
    const fitMode = sheets[cur].cells[old.app.sel].fit as 'fit' | 'fill';
    clickOld(old, '#ctl', 'fitall');
    actions.setFitModeForAllCells(fitMode);
  }
}

/** One arrow key on the Zoom Ruler. The new UI will do the same sums and call setZoom(). */
async function useZoomRuler(session: Session) {
  const { old, fresh, random } = session;
  const state = getState(session);
  if (old.app.tab !== 'cell' || !isEditing(session) || state.isSwapMode) return;
  if (session.photoTool !== 'zoom') return;
  const direction = random.pick([-1, 1]);
  const step = random.isTrue(0.6) ? 10 : 1;
  const ruler = old.query('#ru') as FakeElement & {
    onkeydown(event: unknown): void;
  };
  ruler.onkeydown({
    target: ruler,
    key: direction > 0 ? 'ArrowRight' : 'ArrowLeft',
    shiftKey: step === 10,
    preventDefault: () => {},
  });
  const getPercent = () => {
    const { project, selectedCellIndex } = getState(session);
    const sheet = project.sheets[project.currentSheetIndex];
    return Math.round(sheet.cells[selectedCellIndex!].zoomRatio * 100);
  };
  const before = getPercent();
  let percent = Math.min(600, Math.max(100, before + direction * step));
  if (Math.abs(percent - 100) < 6) percent = 100;
  if (percent !== before) fresh.editor.actions.setZoom(percent / 100);
  setTimeout(() => fresh.editor.store.commitChange(), 400);
  await wait(450);
}

async function useSheets(session: Session) {
  const { old, fresh, random } = session;
  const { actions } = fresh.editor;
  const { cur, sheets } = old.app.P;
  const which = random.pick(['add', 'duplicate', 'clear', 'go', 'go', 'strip']);
  if (which === 'go' && sheets.length > 1) {
    const index = (cur + 1 + random.below(sheets.length - 1)) % sheets.length;
    clickOld(old, '#strip', 'sh', String(index));
    actions.goToSheet(index);
  } else if (which === 'strip' && sheets.length > 1) {
    const item = random.pick(['Move left', 'Move right', 'Delete sheet']);
    const isOff =
      (item === 'Move left' && cur === 0) ||
      (item === 'Move right' && cur === sheets.length - 1);
    if (isOff) return;
    clickOld(old, '#strip', 'sh', String(cur));
    chooseOldMenuItem(old, item);
    if (item === 'Delete sheet') actions.deleteSheet();
    else actions.moveSheet(item === 'Move left' ? 'left' : 'right');
  } else if (which === 'add' || which === 'duplicate') {
    clickOld(old, '.top', 't', 'menu');
    chooseOldMenuItem(old, which === 'add' ? 'Add sheet' : 'Duplicate sheet');
    if (which === 'add') actions.addSheet();
    else actions.duplicateSheet();
  } else if (which === 'clear') {
    const isEmpty = sheets[cur].cells.every((cell) => !cell.img);
    if (isEmpty) return;
    clickOld(old, '.top', 't', 'menu');
    chooseOldMenuItem(old, 'Clear sheet');
    actions.clearSheet();
  }
  await wait(150);
}

function useToast(session: Session) {
  const button = session.old.query('#toast').appended[0] as
    (FakeElement & { onclick(): void }) | undefined;
  const action = session.fresh.toastActions.at(-1);
  if (!button || !action) return;
  // A real Toast goes away with the first press.
  session.old.query('#toast').appended = [];
  session.fresh.toastActions.push(undefined);
  button.onclick();
  action.run();
}

function useTemplates(session: Session) {
  const { old, fresh, random } = session;
  const { actions, templateLibrary } = fresh.editor;
  if (random.isTrue(0.3)) {
    old.query('#tplName').value = 'Mine';
    (
      old.query('#saveForm') as unknown as { onsubmit(e: unknown): void }
    ).onsubmit({ preventDefault: () => {} });
    actions.saveTemplateFromSheet('Mine');
    return;
  }
  const oldIds = [
    ...old.query('#tpls').innerHTML.matchAll(/data-use="([^"]+)"/g),
  ].map((match) => match[1]);
  const ids = oldIds.length ? oldIds : ['print4', 'a4x16'];
  const index = random.below(ids.length);
  clickOld(old, '#tpls', 'use', ids[index]);
  actions.applyTemplate(templateLibrary.getTemplates()[index]);
}

async function startNewProject(session: Session) {
  const { old, fresh } = session;
  clickOld(old, '.top', 't', 'menu');
  chooseOldMenuItem(old, 'New project');
  chooseOldMenuItem(old, 'Clear all sheets and photos');
  void fresh.editor.actions.startNewProject();
  session.photoTool = 'zoom';
  await wait(100);
}

/** How often each input comes, relative to the others. */
const INPUTS: [number, string, (session: Session) => unknown][] = [
  [6, 'addPhotos', addPhotos],
  [3, 'replace', replacePhoto],
  [2, 'samples', addSamples],
  [3, 'library', placeFromLibrary],
  [5, 'layout', chooseLayout],
  [5, 'paper', choosePaper],
  [4, 'frame', changeFrame],
  [20, 'press', press],
  [14, 'tapCell', tapCell],
  [7, 'pinch', pinch],
  [6, 'wheel', turnWheel],
  [8, 'keyboard', useKeyboard],
  [9, 'topBar', useTopBar],
  [9, 'toolKey', pressToolKey],
  [8, 'toolPanel', useToolPanel],
  [4, 'zoomRuler', useZoomRuler],
  [8, 'sheets', useSheets],
  [3, 'toast', useToast],
  [4, 'template', useTemplates],
  [1, 'newProject', startNewProject],
];
const TOTAL_WEIGHT = INPUTS.reduce((sum, [weight]) => sum + weight, 0);

export async function sendRandomInput(session: Session) {
  let rest = session.random.below(TOTAL_WEIGHT);
  const [, name, send] = INPUTS.find(([weight]) => (rest -= weight) < 0)!;
  session.log.push(name);
  const wasEditing = session.old.app.tab === 'cell';
  await send(session);
  if (!wasEditing && session.old.app.tab === 'cell') session.photoTool = 'zoom';
  // Often the next input comes while something still moves.
  await wait(session.random.pick([0, 20, 90, 200, 450, 700]));
}
