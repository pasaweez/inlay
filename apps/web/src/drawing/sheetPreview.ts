import type { Sheet, SizeCanvasPx } from '../domain/types.ts';
import type { SnapGuide } from '../geometry/snapping.ts';
import {
  getRunningCellAnimations,
  type CellAnimations,
  type RunningCellAnimations,
} from './cellAnimations.ts';
import { get2dContext, type SheetDrawInput } from './drawSheet.ts';
import { easeOutCubic, isMotionReduced } from './motion.ts';
import { drawPreviewScene } from './previewScene.ts';

/** Only drawn. Never saved. */
export interface Stretch {
  cellIndex: number;
  /** Added to the saved Offset. */
  offsetXCellFraction: number;
  /** Added to the saved Offset. */
  offsetYCellFraction: number;
  /** Drawn in place of the saved Zoom. null: the Zoom is not stretched. */
  zoomRatio: number | null;
}
export interface GestureOverlay {
  stretch: Stretch | null;
  snapGuides: readonly SnapGuide[];
  snapGuidesShownAtMs: number;
}
export interface PreviewScene extends SheetDrawInput {
  selectedCellIndex: number | null;
  selectedAtMs: number;
  isSwapMode: boolean;
  isShowingOriginal: boolean;
  gestureOverlay: GestureOverlay;
}
export interface SheetPreview {
  /** Many calls before the next animation frame make one draw. */
  requestDraw(): void;
  startCrossfade(durationMs: number): void;
  /** A new size draws and clamps at once, because a canvas is empty after a size change. The same size only asks for a draw. */
  setCanvasSize(size: SizeCanvasPx): void;
  getCanvasSize(): SizeCanvasPx;
  destroy(): void;
}
export function createSheetPreview(options: {
  canvas: HTMLCanvasElement;
  animations: CellAnimations;
  getScene: () => PreviewScene;
  onSheetClamped: (drawnSheet: Sheet, clampedSheet: Sheet) => void;
}): SheetPreview {
  const { canvas, getScene, onSheetClamped } = options;
  const running: RunningCellAnimations = getRunningCellAnimations(
    options.animations,
  );
  const photoLayer = document.createElement('canvas');
  const crossfade = createCrossfade(canvas);
  let drawRequestId = 0;

  /** True while something still moves. */
  function drawScene(): boolean {
    const scene = getScene();
    const { clampedSheet, isMoving } = drawPreviewScene(
      { canvas, photoLayer, running },
      scene,
    );
    if (clampedSheet !== scene.sheet) onSheetClamped(scene.sheet, clampedSheet);
    return isMoving;
  }

  function requestDraw() {
    if (drawRequestId) return;
    drawRequestId = requestAnimationFrame(() => {
      drawRequestId = 0;
      const isSceneMoving = drawScene();
      const isFading = crossfade.drawOver();
      if (isSceneMoving || isFading) requestDraw();
    });
  }

  return {
    requestDraw,
    startCrossfade: (durationMs) => crossfade.start(durationMs),
    setCanvasSize(size) {
      if (size.width !== canvas.width || size.height !== canvas.height) {
        canvas.width = size.width;
        canvas.height = size.height;
        try {
          drawScene();
        } catch {
          // The next animation frame draws again and reports the error there.
        }
      }
      requestDraw();
    },
    getCanvasSize: () => ({ width: canvas.width, height: canvas.height }),
    destroy: () => cancelAnimationFrame(drawRequestId),
  };
}

/** Fades from a copy of the last picture to the new one. */
function createCrossfade(canvas: HTMLCanvasElement) {
  const previousPicture = document.createElement('canvas');
  let startedAtMs = 0;
  let durationMs = 0;

  return {
    start(newDurationMs: number) {
      if (isMotionReduced() || !canvas.width) return;
      previousPicture.width = canvas.width;
      previousPicture.height = canvas.height;
      get2dContext(previousPicture).drawImage(canvas, 0, 0);
      startedAtMs = performance.now();
      durationMs = newDurationMs;
    },
    /** True while the old picture still shows. */
    drawOver(): boolean {
      if (!durationMs) return false;
      const progressRatio = (performance.now() - startedAtMs) / durationMs;
      if (progressRatio >= 1) {
        durationMs = 0;
        return false;
      }
      const context = get2dContext(canvas);
      context.globalAlpha = 1 - easeOutCubic(progressRatio);
      context.drawImage(previousPicture, 0, 0);
      context.globalAlpha = 1;
      return true;
    },
  };
}
