import type {
  PhotoId,
  PhotoTransform,
  RectSheetWidthFraction,
  SheetId,
} from '../domain/types.ts';
import { easeOutCubic, isMotionReduced } from './motion.ts';

export interface CellAnimations {
  moveCell(
    sheetId: SheetId,
    cellIndex: number,
    fromRect: RectSheetWidthFraction,
    durationMs: number,
  ): void;
  fadeInCell(sheetId: SheetId, cellIndex: number, durationMs: number): void;
  /** The Cell stays hidden until markPhotoReady() is called for the Photo. */
  fadeInCellWhenPhotoReady(
    sheetId: SheetId,
    cellIndex: number,
    photoId: PhotoId,
    durationMs: number,
  ): void;
  markPhotoReady(photoId: PhotoId): void;
  changePhotoTransform(
    sheetId: SheetId,
    cellIndex: number,
    from: PhotoTransform,
    durationMs: number,
  ): void;
  clear(): void;
}
/** What the Preview reads. Only drawing/ uses it. A finished animation is removed when it is read. */
export interface RunningCellAnimations {
  getCellChange(
    sheetId: SheetId,
    cellIndex: number,
    nowMs: number,
  ): {
    progressRatio: number;
    fromRect: RectSheetWidthFraction | null;
    isFade: boolean;
  } | null;
  getTransformChange(
    sheetId: SheetId,
    cellIndex: number,
    nowMs: number,
  ): { progressRatio: number; fromTransform: PhotoTransform } | null;
}

interface Timing {
  startedAtMs: number;
  durationMs: number;
}
interface CellChange extends Timing {
  fromRect: RectSheetWidthFraction | null;
  isFade: boolean;
  waitingForPhotoId: PhotoId | null;
}
interface TransformChange extends Timing {
  fromTransform: PhotoTransform;
}

const runningByAnimations = new WeakMap<
  CellAnimations,
  RunningCellAnimations
>();

export function getRunningCellAnimations(
  animations: CellAnimations,
): RunningCellAnimations {
  const running = runningByAnimations.get(animations);
  if (!running) throw new Error('Not made by createCellAnimations()');
  return running;
}

export function createCellAnimations(): CellAnimations {
  // A move and a fade of one Cell share one place, so the new one replaces the old one.
  const cellChanges = new Map<string, CellChange>();
  const transformChanges = new Map<string, TransformChange>();
  const animations = createStarters(cellChanges, transformChanges);
  runningByAnimations.set(animations, {
    getCellChange: (sheetId, cellIndex, nowMs) =>
      readRunning(cellChanges, getCellKey(sheetId, cellIndex), nowMs),
    getTransformChange: (sheetId, cellIndex, nowMs) =>
      readRunning(transformChanges, getCellKey(sheetId, cellIndex), nowMs),
  });
  return animations;
}

function getCellKey(sheetId: SheetId, cellIndex: number): string {
  return `${sheetId}:${cellIndex}`;
}

function readRunning<T extends Timing>(
  changes: Map<string, T>,
  key: string,
  nowMs: number,
): (T & { progressRatio: number }) | null {
  const change = changes.get(key);
  if (!change) return null;
  const progressRatio = isMotionReduced()
    ? 1
    : easeOutCubic((nowMs - change.startedAtMs) / change.durationMs);
  if (progressRatio >= 1) {
    changes.delete(key);
    return null;
  }
  return { ...change, progressRatio };
}

function createStarters(
  cellChanges: Map<string, CellChange>,
  transformChanges: Map<string, TransformChange>,
): CellAnimations {
  const fadeIn = (
    sheetId: SheetId,
    cellIndex: number,
    durationMs: number,
    waitingForPhotoId: PhotoId | null,
  ) => {
    // A start far in the future keeps the Cell hidden until the Photo is ready.
    const startedAtMs =
      performance.now() + (waitingForPhotoId === null ? 0 : 1e9);
    cellChanges.set(getCellKey(sheetId, cellIndex), {
      fromRect: null,
      isFade: true,
      startedAtMs,
      durationMs,
      waitingForPhotoId,
    });
  };

  return {
    moveCell(sheetId, cellIndex, fromRect, durationMs) {
      cellChanges.set(getCellKey(sheetId, cellIndex), {
        fromRect,
        isFade: false,
        startedAtMs: performance.now(),
        durationMs,
        waitingForPhotoId: null,
      });
    },
    fadeInCell: (sheetId, cellIndex, durationMs) =>
      fadeIn(sheetId, cellIndex, durationMs, null),
    fadeInCellWhenPhotoReady: (sheetId, cellIndex, photoId, durationMs) =>
      fadeIn(sheetId, cellIndex, durationMs, photoId),
    markPhotoReady(photoId) {
      for (const change of cellChanges.values()) {
        if (change.waitingForPhotoId !== photoId) continue;
        change.startedAtMs = performance.now();
        change.waitingForPhotoId = null;
      }
    },
    changePhotoTransform(sheetId, cellIndex, from, durationMs) {
      transformChanges.set(getCellKey(sheetId, cellIndex), {
        fromTransform: from,
        startedAtMs: performance.now(),
        durationMs,
      });
    },
    clear() {
      cellChanges.clear();
      transformChanges.clear();
    },
  };
}
