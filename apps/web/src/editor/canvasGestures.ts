import { clampNumber } from '../domain/numbers.ts';
import { getCurrentSheet, getPhotoTransform } from '../domain/project.ts';
import type {
  EdgeAllowance,
  PhotoSource,
  PointCanvasPx,
} from '../domain/types.ts';
import type { CellAnimations } from '../drawing/cellAnimations.ts';
import type { GestureOverlay, Stretch } from '../drawing/sheetPreview.ts';
import type { PhotoMeasure } from '../geometry/photoGeometry.ts';
import { getCellIndexAtPoint } from '../geometry/sheetGeometry.ts';
import {
  getDistanceCanvasPx,
  getOffsetStretchCellFraction,
  getStretchedZoomRatio,
  snapOffset,
  snapZoom,
  type OffsetSnap,
  type SnapGuide,
} from '../geometry/snapping.ts';
import type { ToastAction } from './createEditor.ts';
import type { EditorActions } from './editorActions.ts';
import { getReadyPhotoCell, type EditorStore } from './editorStore.ts';
import {
  changeCell,
  getCurrentCellRects,
  measureReadyPhoto,
  zoomPhoto,
  type PreviewGeometry,
} from './projectChanges.ts';

export interface CanvasGestures {
  getOverlay(): GestureOverlay;
  destroy(): void;
}

// Both are 6, but the first counts canvas pixels and the second CSS pixels, as before.
const DRAG_START_DISTANCE_CANVAS_PX = 6;
const SNAP_DISTANCE_CSS_PX = 6;
const SPRING_BACK_MS = 300;
const WHEEL_COMMIT_DELAY_MS = 300;
const WHEEL_ZOOM_PER_DELTA = 0.0015;
const MIN_ZOOM_RATIO = 1;
const MAX_ZOOM_RATIO = 6;
/** A Pinch below this in Fill offers Fit, because the user wants to see the whole Photo. */
const FIT_HINT_ZOOM_RATIO = 0.85;

interface Drag {
  /** The Cell that was pressed. null: the press was outside every Cell. */
  cellIndex: number | null;
  startPoint: PointCanvasPx;
  lastPoint: PointCanvasPx;
  hasMoved: boolean;
  /** Where the finger wants the Photo. The saved Offset can differ, after a Snap or a limit. */
  rawOffsetXCellFraction: number;
  rawOffsetYCellFraction: number;
}
interface Pinch {
  startDistanceCanvasPx: number;
  startZoomRatio: number;
  lowestRawZoomRatio: number;
}

interface GestureOptions {
  canvas: HTMLCanvasElement;
  store: EditorStore;
  actions: EditorActions;
  photos: PhotoSource;
  getEdgeAllowance: () => EdgeAllowance;
  animations: CellAnimations;
  requestDraw: () => void;
  onEmptyCellTap: (cellIndex: number) => void;
  showToast: (message: string, action?: ToastAction) => void;
}

/** Everything about a running gesture. None of it is React state. */
interface Gestures extends GestureOptions {
  activePointers: Map<number, PointCanvasPx>;
  drag: Drag | null;
  pinch: Pinch | null;
  stretch: Stretch | null;
  snapGuides: readonly SnapGuide[];
  snapGuidesShownAtMs: number;
  /** Tells if the Guides changed, so that they fade in only then. */
  shownGuidesKey: string;
}

/** Adds plain DOM listeners, because React makes the wheel listener passive. */
export function attachCanvasGestures(options: GestureOptions): CanvasGestures {
  const gestures: Gestures = {
    ...options,
    activePointers: new Map(),
    drag: null,
    pinch: null,
    stretch: null,
    snapGuides: [],
    snapGuidesShownAtMs: 0,
    shownGuidesKey: '',
  };
  const listeners = new AbortController();
  const { signal } = listeners;
  const { canvas } = options;
  canvas.addEventListener(
    'pointerdown',
    (event) => pressPointer(gestures, event),
    { signal },
  );
  canvas.addEventListener(
    'pointermove',
    (event) => movePointer(gestures, event),
    { signal },
  );
  // A cancel ends a gesture like a release.
  for (const type of ['pointerup', 'pointercancel'] as const)
    canvas.addEventListener(type, (event) => endPointer(gestures, event), {
      signal,
    });
  const wheel = createWheelZoom(gestures);
  canvas.addEventListener('wheel', (event) => wheel.turn(event), {
    signal,
    passive: false,
  });
  const unsubscribe = clearGuidesOnSelection(gestures);

  return {
    getOverlay: () => ({
      stretch: gestures.stretch,
      snapGuides: gestures.snapGuides,
      snapGuidesShownAtMs: gestures.snapGuidesShownAtMs,
    }),
    destroy() {
      listeners.abort();
      wheel.cancel();
      unsubscribe();
    },
  };
}

/** Guides belong to one Selected Cell. Escape or another Sheet can change it during a Drag. */
function clearGuidesOnSelection(gestures: Gestures): () => void {
  const readKey = () => {
    const { selectedAtMs, project } = gestures.store.getState();
    return `${selectedAtMs}:${project.currentSheetIndex}`;
  };
  let key = readKey();
  return gestures.store.subscribe(() => {
    const newKey = readKey();
    if (newKey === key) return;
    key = newKey;
    gestures.snapGuides = [];
  });
}

/** Also for files that the user drops on the Stage. */
export function toCanvasPoint(
  canvas: HTMLCanvasElement,
  event: { clientX: number; clientY: number },
): PointCanvasPx {
  const bounds = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - bounds.left) * canvas.width) / bounds.width,
    y: ((event.clientY - bounds.top) * canvas.height) / bounds.height,
  };
}

function getGeometry(gestures: Gestures): PreviewGeometry {
  const { width, height } = gestures.canvas;
  return {
    canvasSize: { width, height },
    edgeAllowance: gestures.getEdgeAllowance(),
  };
}

/** The Selected Cell, when its Photo can be edited now. */
function getEditedCell({ store, photos }: Gestures) {
  const { project, selectedCellIndex } = store.getState();
  if (selectedCellIndex === null) return null;
  const ready = getReadyPhotoCell(project, selectedCellIndex, photos);
  return ready && { ...ready, cellIndex: selectedCellIndex };
}

function getPinchDistanceCanvasPx({ activePointers }: Gestures): number {
  const [first, second] = [...activePointers.values()];
  return getDistanceCanvasPx(first, second);
}

function pressPointer(gestures: Gestures, event: PointerEvent): void {
  const { canvas, activePointers } = gestures;
  canvas.setPointerCapture(event.pointerId);
  const point = toCanvasPoint(canvas, event);
  activePointers.set(event.pointerId, point);
  if (activePointers.size === 1) pressFirstPointer(gestures, point);
  else if (activePointers.size === 2) startPinch(gestures);
}

function pressFirstPointer(gestures: Gestures, point: PointCanvasPx): void {
  const { store, actions, photos } = gestures;
  const { project, selectedCellIndex, isSwapMode } = store.getState();
  const cellRects = getCurrentCellRects(project, getGeometry(gestures));
  const cellIndex = getCellIndexAtPoint(cellRects, point);
  if (
    isSwapMode &&
    selectedCellIndex !== null &&
    cellIndex !== null &&
    cellIndex !== selectedCellIndex
  ) {
    gestures.drag = null;
    actions.swapCells(selectedCellIndex, cellIndex);
    return;
  }
  const cell =
    cellIndex === null ? undefined : getCurrentSheet(project).cells[cellIndex];
  gestures.drag = {
    cellIndex,
    startPoint: point,
    lastPoint: point,
    hasMoved: false,
    rawOffsetXCellFraction: cell?.offsetXCellFraction || 0,
    rawOffsetYCellFraction: cell?.offsetYCellFraction || 0,
  };
  // Selected on press, so that the same press can go on as a Drag.
  if (
    cellIndex !== selectedCellIndex &&
    getReadyPhotoCell(project, cellIndex, photos)
  )
    actions.selectCell(cellIndex);
  else if (cellIndex === null && selectedCellIndex !== null)
    actions.selectCell(null);
}

function startPinch(gestures: Gestures): void {
  const edited = getEditedCell(gestures);
  if (!edited) return;
  gestures.pinch = {
    startDistanceCanvasPx: getPinchDistanceCanvasPx(gestures),
    startZoomRatio: edited.cell.zoomRatio,
    lowestRawZoomRatio: Infinity,
  };
  // So that the release does not count as a tap.
  if (gestures.drag) gestures.drag.hasMoved = true;
}

function movePointer(gestures: Gestures, event: PointerEvent): void {
  const { activePointers, pinch, drag } = gestures;
  if (!activePointers.has(event.pointerId)) return;
  const point = toCanvasPoint(gestures.canvas, event);
  activePointers.set(event.pointerId, point);
  const edited = getEditedCell(gestures);
  if (!edited) return;
  if (pinch && activePointers.size === 2)
    movePinch(gestures, pinch, edited.cellIndex);
  else if (drag && drag.cellIndex === edited.cellIndex)
    moveDrag(gestures, drag, point, event.altKey);
}

function movePinch(gestures: Gestures, pinch: Pinch, cellIndex: number): void {
  const rawZoomRatio =
    (pinch.startZoomRatio * getPinchDistanceCanvasPx(gestures)) /
    pinch.startDistanceCanvasPx;
  pinch.lowestRawZoomRatio = Math.min(pinch.lowestRawZoomRatio, rawZoomRatio);
  gestures.stretch =
    rawZoomRatio < MIN_ZOOM_RATIO
      ? {
          cellIndex,
          offsetXCellFraction: 0,
          offsetYCellFraction: 0,
          zoomRatio: getStretchedZoomRatio(rawZoomRatio),
        }
      : null;
  setZoom(
    gestures,
    cellIndex,
    clampNumber(snapZoom(rawZoomRatio), MIN_ZOOM_RATIO, MAX_ZOOM_RATIO),
  );
}

function setZoom(
  gestures: Gestures,
  cellIndex: number,
  zoomRatio: number,
): void {
  gestures.store.changeProject((project) =>
    zoomPhoto(
      project,
      cellIndex,
      zoomRatio,
      gestures.photos,
      getGeometry(gestures),
    ),
  );
  // The Stretch can change while the Project does not.
  gestures.requestDraw();
}

function moveDrag(
  gestures: Gestures,
  drag: Drag,
  point: PointCanvasPx,
  isSnapOff: boolean,
): void {
  const { store, photos, canvas } = gestures;
  const cellIndex = drag.cellIndex!;
  const found = measureReadyPhoto(
    store.getState().project,
    cellIndex,
    photos,
    getGeometry(gestures),
  );
  if (!found) return;
  const { cellRect, measure } = found;
  drag.rawOffsetXCellFraction += (point.x - drag.lastPoint.x) / cellRect.width;
  drag.rawOffsetYCellFraction += (point.y - drag.lastPoint.y) / cellRect.height;
  drag.lastPoint = point;
  if (
    getDistanceCanvasPx(point, drag.startPoint) > DRAG_START_DISTANCE_CANVAS_PX
  )
    drag.hasMoved = true;
  if (!drag.hasMoved) return;

  // The order of the operations is the old one, so that the floating point results are equal.
  const snapDistanceCanvasPx =
    (SNAP_DISTANCE_CSS_PX * canvas.width) /
    canvas.getBoundingClientRect().width;
  const snap = isSnapOff
    ? clampRawOffset(drag, measure)
    : snapOffset({
        rawOffsetXCellFraction: drag.rawOffsetXCellFraction,
        rawOffsetYCellFraction: drag.rawOffsetYCellFraction,
        measure,
        cellRect,
        snapDistanceCanvasPx,
      });
  stretchToFinger(gestures, drag, snap);
  showGuides(gestures, snap.guides);
  store.changeProject((project) =>
    changeCell(project, cellIndex, (cell) => ({
      ...cell,
      offsetXCellFraction: snap.offsetXCellFraction,
      offsetYCellFraction: snap.offsetYCellFraction,
    })),
  );
  gestures.requestDraw();
}

/** With the Snap off (Alt), the Offset still stops at its limit. */
function clampRawOffset(drag: Drag, measure: PhotoMeasure): OffsetSnap {
  const { offsetLimitXCellFraction, offsetLimitYCellFraction } = measure;
  return {
    offsetXCellFraction: clampNumber(
      drag.rawOffsetXCellFraction,
      -offsetLimitXCellFraction,
      offsetLimitXCellFraction,
    ),
    offsetYCellFraction: clampNumber(
      drag.rawOffsetYCellFraction,
      -offsetLimitYCellFraction,
      offsetLimitYCellFraction,
    ),
    guides: [],
  };
}

/** The drawn Photo follows the finger a little where the saved Offset does not. */
function stretchToFinger(
  gestures: Gestures,
  drag: Drag,
  shown: { offsetXCellFraction: number; offsetYCellFraction: number },
): void {
  const x = getOffsetStretchCellFraction(
    drag.rawOffsetXCellFraction - shown.offsetXCellFraction,
  );
  const y = getOffsetStretchCellFraction(
    drag.rawOffsetYCellFraction - shown.offsetYCellFraction,
  );
  gestures.stretch =
    x || y
      ? {
          cellIndex: drag.cellIndex!,
          offsetXCellFraction: x,
          offsetYCellFraction: y,
          zoomRatio: null,
        }
      : null;
}

function showGuides(gestures: Gestures, guides: readonly SnapGuide[]): void {
  const key = guides
    .map((guide) => guide.axis + Math.round(guide.positionCanvasPx))
    .join();
  // Also when the last Guide goes away, as before.
  if (key !== gestures.shownGuidesKey)
    gestures.snapGuidesShownAtMs = performance.now();
  gestures.shownGuidesKey = key;
  gestures.snapGuides = guides;
}

/** Lets the stretched Photo spring back into place. */
function releaseStretch(gestures: Gestures): void {
  const { stretch, store, animations } = gestures;
  if (!stretch) return;
  gestures.stretch = null;
  const sheet = getCurrentSheet(store.getState().project);
  const cell = sheet.cells[stretch.cellIndex];
  if (cell?.photoId) {
    animations.changePhotoTransform(
      sheet.id,
      stretch.cellIndex,
      {
        ...getPhotoTransform(cell),
        offsetXCellFraction:
          cell.offsetXCellFraction + stretch.offsetXCellFraction,
        offsetYCellFraction:
          cell.offsetYCellFraction + stretch.offsetYCellFraction,
        zoomRatio: stretch.zoomRatio || cell.zoomRatio,
      },
      SPRING_BACK_MS,
    );
  }
  gestures.requestDraw();
}

function endPointer(gestures: Gestures, event: PointerEvent): void {
  const { activePointers } = gestures;
  if (!activePointers.delete(event.pointerId)) return;
  if (activePointers.size < 2 && gestures.pinch) endPinch(gestures);
  if (activePointers.size === 0 && gestures.drag) endDrag(gestures);
}

// The Fit hint shows once per page load. The store lives as long as the Editor, so a new
// Stage does not show it again.
const storesWithFitHintShown = new WeakSet<EditorStore>();

function endPinch(gestures: Gestures): void {
  const { store, actions } = gestures;
  const { lowestRawZoomRatio } = gestures.pinch!;
  const cellIndex = store.getState().selectedCellIndex;
  gestures.pinch = null;
  releaseStretch(gestures);
  store.commitChange();
  const getFilledCell = () =>
    cellIndex === null
      ? undefined
      : getCurrentSheet(store.getState().project).cells[cellIndex];
  if (
    lowestRawZoomRatio >= FIT_HINT_ZOOM_RATIO ||
    storesWithFitHintShown.has(store) ||
    getFilledCell()?.fitMode !== 'fill'
  )
    return;
  storesWithFitHintShown.add(store);
  gestures.showToast('Fit shows the whole photo.', {
    label: 'Use Fit',
    run: () => {
      if (getFilledCell()?.photoId) actions.setFitMode(cellIndex!, 'fit');
    },
  });
}

function endDrag(gestures: Gestures): void {
  const { store, onEmptyCellTap } = gestures;
  const { cellIndex, hasMoved } = gestures.drag!;
  releaseStretch(gestures);
  if (hasMoved) store.commitChange();
  else if (cellIndex !== null) {
    const sheet = getCurrentSheet(store.getState().project);
    if (sheet.cells[cellIndex] && !sheet.cells[cellIndex].photoId)
      onEmptyCellTap(cellIndex);
  }
  gestures.drag = null;
  gestures.snapGuides = [];
  gestures.shownGuidesKey = '';
  gestures.requestDraw();
}

/** Zooms the Selected Cell, wherever the pointer is. Turns close together are one History Step. */
function createWheelZoom(gestures: Gestures) {
  let commitTimer: ReturnType<typeof setTimeout> | undefined;
  // The Snap goes on a copy. Or small steps would never leave 100% or 200%.
  let rawZoomRatio: number | null = null;

  return {
    turn(event: WheelEvent) {
      const edited = getEditedCell(gestures);
      if (!edited) return;
      event.preventDefault();
      rawZoomRatio = clampNumber(
        (rawZoomRatio ?? edited.cell.zoomRatio) *
          Math.exp(-event.deltaY * WHEEL_ZOOM_PER_DELTA),
        MIN_ZOOM_RATIO,
        MAX_ZOOM_RATIO,
      );
      setZoom(gestures, edited.cellIndex, snapZoom(rawZoomRatio));
      clearTimeout(commitTimer);
      commitTimer = setTimeout(() => {
        rawZoomRatio = null;
        gestures.store.commitChange();
      }, WHEEL_COMMIT_DELAY_MS);
    },
    cancel: () => clearTimeout(commitTimer),
  };
}
