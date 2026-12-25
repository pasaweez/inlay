/** Gives the old draw loop and the new Preview the same state and the same animations. */
import type { PhotoTransform } from '../domain/types.ts';
import { randomCell } from '../geometry/cases.testing.ts';
import {
  toOldAdjustments,
  toOldCell,
  toOldStyle,
  type OldDrawing,
  type OldScene,
  type OldSheet,
} from '../geometry/oldDrawing.testing.ts';
import { getCellRects } from '../geometry/sheetGeometry.ts';
import type { CellAnimations } from './cellAnimations.ts';
import type { PreviewScene } from './sheetPreview.ts';

export interface PreviewPair {
  old: OldDrawing;
  animations: CellAnimations;
  state: PreviewScene;
  size: { width: number; height: number };
}

export function createPreviewState(
  scene: Omit<
    PreviewScene,
    | 'selectedCellIndex'
    | 'selectedAtMs'
    | 'isSwapMode'
    | 'isShowingOriginal'
    | 'gestureOverlay'
  >,
): PreviewScene {
  return {
    ...scene,
    selectedCellIndex: null,
    selectedAtMs: 0,
    isSwapMode: false,
    isShowingOriginal: false,
    gestureOverlay: { stretch: null, snapGuides: [], snapGuidesShownAtMs: 0 },
  };
}

function toOldTransform(transform: PhotoTransform) {
  const { img: _, ...rest } = toOldCell({ ...transform, photoId: null });
  return rest;
}

/** The state of the new Preview, as the global variables of the old code. */
export function toOldScene(state: PreviewScene, oldSheet: OldSheet): OldScene {
  const { stretch, snapGuides, snapGuidesShownAtMs } = state.gestureOverlay;
  return {
    project: {
      sheets: [oldSheet],
      cur: 0,
      style: toOldStyle(state.sheetStyle),
      adj: toOldAdjustments(state.adjustments),
    },
    selectedCellIndex: state.selectedCellIndex ?? -1,
    selectedAtMs: state.selectedAtMs,
    isSwapMode: state.isSwapMode,
    isShowingOriginal: state.isShowingOriginal,
    guides: snapGuides.map((g) => ({ a: g.axis, p: g.positionCanvasPx })),
    guidesShownAtMs: snapGuidesShownAtMs,
    stretch: stretch && {
      i: stretch.cellIndex,
      dx: stretch.offsetXCellFraction,
      dy: stretch.offsetYCellFraction,
      s: stretch.zoomRatio,
    },
  };
}

/** The clock must be at 1000 ms. Starts the same random animations, selection, Guides, and Stretch on both sides. */
export function startRandomMotion(pair: PreviewPair, random: () => number) {
  const { state, old, animations, size } = pair;
  const { sheet, sheetStyle, edgeAllowance } = state;
  const rects = getCellRects(size, sheet.layoutId, sheetStyle, edgeAllowance);
  sheet.cells.forEach((cell, i) => {
    const key = `${sheet.id}:${i}`;
    const choice = Math.floor(random() * 6);
    if (choice === 0) {
      const from = rects[Math.floor(random() * rects.length)];
      const scale = (value: number) => value / size.width;
      const fromRect = {
        x: scale(from.x),
        y: scale(from.y),
        width: scale(from.width),
        height: scale(from.height),
      };
      animations.moveCell(sheet.id, i, fromRect, 240);
      const { width: w, height: h, x, y } = fromRect;
      old.anims.set(key, { from: { x, y, w, h }, start: 1000, dur: 240 });
    } else if (choice === 1) {
      animations.fadeInCell(sheet.id, i, 220);
      old.anims.set(key, { start: 1000, dur: 220, fade: true });
    } else if (choice === 2 && cell.photoId !== null) {
      animations.fadeInCellWhenPhotoReady(sheet.id, i, cell.photoId, 220);
      const start = 1000 + 1e9;
      const wait = cell.photoId;
      old.anims.set(key, { start, dur: 220, fade: true, wait });
    }
    if (random() < 0.4) {
      const from = randomCell(random, null);
      animations.changePhotoTransform(sheet.id, i, from, 220);
      const tf = toOldTransform(from);
      old.anims.set(`${key}:tf`, { tf, start: 1000, dur: 220 });
    }
  });
  startRandomSelection(pair, random);
}

function startRandomSelection(
  { state, size }: PreviewPair,
  random: () => number,
) {
  const { sheet } = state;
  const selected = Math.floor(random() * sheet.cells.length);
  if (random() < 0.7) state.selectedCellIndex = selected;
  state.selectedAtMs = 1000;
  state.isSwapMode = random() < 0.3;
  state.isShowingOriginal = random() < 0.2;
  state.gestureOverlay = {
    stretch:
      random() < 0.5
        ? {
            cellIndex: selected,
            offsetXCellFraction: random() * 0.4 - 0.2,
            offsetYCellFraction: random() * 0.4 - 0.2,
            zoomRatio: random() < 0.5 ? null : 0.7 + random() * 0.3,
          }
        : null,
    snapGuides:
      random() < 0.5
        ? [
            { axis: 'x', positionCanvasPx: random() * size.width },
            { axis: 'y', positionCanvasPx: random() * size.height },
          ]
        : [],
    snapGuidesShownAtMs: 1000,
  };
}

/** The Photo of a waiting fade is ready. */
export function markReady(pair: PreviewPair, photoId: string, nowMs: number) {
  pair.animations.markPhotoReady(photoId);
  for (const animation of pair.old.anims.values())
    if (animation.wait === photoId) {
      animation.start = nowMs;
      delete animation.wait;
    }
}
