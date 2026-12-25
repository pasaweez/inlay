import type { Sheet } from '../domain/types.ts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createRandom,
  edgeStorage,
  getCanvasSize,
  loadOldGeometry,
} from '../geometry/cases.testing.ts';
import { toOldSheet, type OldDrawing } from '../geometry/oldDrawing.testing.ts';
import { OLD_APP_SOURCE } from '../geometry/oldSource.testing.ts';
import { createFakeDom, type CanvasLog } from './canvas.testing.ts';
import { createCellAnimations } from './cellAnimations.ts';
import {
  createPreviewState,
  markReady,
  startRandomMotion,
  toOldScene,
} from './previewPair.testing.ts';
import {
  everyScene,
  fillOldImages,
  images,
  type Scene,
} from './scenes.testing.ts';
import { createSheetPreview, type PreviewScene } from './sheetPreview.ts';

/** One side of the comparison: its own canvases, clock, and animation animationFrames. */
function createWorld(isMotionReduced: boolean) {
  const dom = createFakeDom();
  const animationFrames: (() => void)[] = [];
  const clock = { nowMs: 1000 };
  const globals = {
    document: dom.document,
    performance: { now: () => clock.nowMs },
    matchMedia: () => ({ matches: isMotionReduced }),
    requestAnimationFrame: (callback: () => void) =>
      animationFrames.push(callback),
    cancelAnimationFrame: () => {},
  };
  return {
    dom,
    clock,
    globals,
    canvas: dom.createCanvas('target', 90),
    animationFrames,
    /** Runs the waiting animation frame. The new globals must be in place. */
    runFrame() {
      for (const [name, value] of Object.entries(globals))
        vi.stubGlobal(name, value);
      animationFrames.shift()?.();
    },
  };
}

/** The draw loop makes its two canvases in another order, so name them by what they do. */
function normalize(log: CanvasLog): CanvasLog {
  const roles = new Map<unknown, string>();
  for (const [name, method, options] of log)
    if (method === 'getContext' && name !== 'target')
      roles.set(name, options ? 'layer' : 'previousPicture');
  return log
    .filter(([, method]) => method !== 'getContext')
    .map(([name, ...rest]) => [
      roles.get(name) ?? (name === 'target' ? 'target' : 'made'),
      ...rest,
    ]);
}

/** Each side reads the globals of its own world. */
function enter(world: ReturnType<typeof createWorld>) {
  for (const [name, value] of Object.entries(world.globals))
    vi.stubGlobal(name, value);
}

function loadOldPreview(
  scene: Scene,
  world: ReturnType<typeof createWorld>,
): OldDrawing {
  const old = loadOldGeometry(OLD_APP_SOURCE, {
    ...world.globals,
    localStorage: edgeStorage(scene.edgeAllowance),
    previewCanvas: world.canvas,
    previewSource: (id) => images.get(id) ?? null,
  });
  fillOldImages(old.images);
  return old;
}

function createPair(scene: Scene, width: number, isMotionReduced: boolean) {
  const size = getCanvasSize(scene.sheetStyle, width);
  const oldWorld = createWorld(isMotionReduced);
  const newWorld = createWorld(isMotionReduced);
  Object.assign(oldWorld.canvas, size);
  Object.assign(newWorld.canvas, size);

  const old = loadOldPreview(scene, oldWorld);
  for (const [name, value] of Object.entries(newWorld.globals))
    vi.stubGlobal(name, value);
  const animations = createCellAnimations();
  const state = createPreviewState(scene);
  const oldSheet = toOldSheet(scene.sheet);
  const preview = createSheetPreview({
    canvas: newWorld.canvas as unknown as HTMLCanvasElement,
    animations,
    getScene: () => state,
    onSheetClamped: (drawn, clamped) => {
      expect(drawn).toBe(state.sheet);
      state.sheet = clamped;
    },
  });

  /** Gives the old code the same state, then draws one animation frame on each side. */
  function drawBoth() {
    old.setScene(toOldScene(state, oldSheet));
    oldWorld.dom.log.length = newWorld.dom.log.length = 0;
    old.draw();
    preview.requestDraw();
    oldWorld.runFrame();
    newWorld.runFrame();
    // One more animation frame waits on both sides, or on neither: it still moves, or not.
    expect(newWorld.animationFrames.length).toBe(
      oldWorld.animationFrames.length,
    );
    expect(normalize(newWorld.dom.log)).toEqual(normalize(oldWorld.dom.log));
    expect(toOldSheet(state.sheet)).toEqual(oldSheet);
    return newWorld.dom.log.length;
  }

  return {
    enterNewWorld: () => enter(newWorld),
    old,
    animations,
    state,
    preview,
    drawBoth,
    size,
    setTime(nowMs: number) {
      oldWorld.clock.nowMs = newWorld.clock.nowMs = nowMs;
    },
    startCrossfade(durationMs: number) {
      enter(oldWorld);
      old.xfade(durationMs);
      enter(newWorld);
      preview.startCrossfade(durationMs);
    },
  };
}

describe('the Preview against the old draw loop', () => {
  beforeEach(() => vi.stubGlobal('matchMedia', () => ({ matches: false })));
  afterEach(() => vi.unstubAllGlobals());

  it.each([false, true])(
    'makes the same canvas calls in each frame, reduced motion %s',
    (isMotionReduced) => {
      const random = createRandom(31);
      let callCount = 0;
      for (const scene of everyScene(150)) {
        const pair = createPair(scene, 80, isMotionReduced);
        pair.enterNewWorld();
        startRandomMotion(pair, random);
        for (const nowMs of [1000, 1016, 1100, 1215, 1300, 1600]) {
          pair.setTime(nowMs);
          if (nowMs === 1100) {
            markReady(pair, '0', nowMs);
            pair.startCrossfade(160);
          }
          callCount += pair.drawBoth();
        }
      }
      expect(callCount).toBeGreaterThan(10_000);
    },
    120_000,
  );
});

describe('a new canvas size', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('draws at once after a new size, and only asks for a draw for the same size', () => {
    const [scene] = everyScene(1);
    const world = createWorld(false);
    for (const [name, value] of Object.entries(world.globals))
      vi.stubGlobal(name, value);
    const state = { ...scene, gestureOverlay: { snapGuides: [] } };
    const preview = createSheetPreview({
      canvas: world.canvas as unknown as HTMLCanvasElement,
      animations: createCellAnimations(),
      getScene: () => state as unknown as PreviewScene,
      onSheetClamped: () => {},
    });
    const drawCount = () =>
      world.dom.log.filter(
        ([name, method]) => [name, method].join() === 'target,fillRect',
      ).length;

    preview.setCanvasSize({ width: 100, height: 150 });
    expect(drawCount()).toBe(1);
    expect(preview.getCanvasSize()).toEqual({ width: 100, height: 150 });
    preview.requestDraw();
    preview.requestDraw();
    world.runFrame();
    world.runFrame();
    expect(drawCount()).toBe(2);
    preview.setCanvasSize({ width: 100, height: 150 });
    expect(drawCount()).toBe(2);
    world.runFrame();
    expect(drawCount()).toBe(3);
  });

  it('reports the clamp before setCanvasSize() returns', () => {
    const world = createWorld(false);
    for (const [name, value] of Object.entries(world.globals))
      vi.stubGlobal(name, value);
    const [scene] = everyScene(1);
    const cells = scene.sheet.cells.map((cell) => ({
      ...cell,
      photoId: '0',
      offsetXCellFraction: 9,
    }));
    const state = createPreviewState({
      ...scene,
      sheet: { ...scene.sheet, cells },
    });
    const clampedSheets: Sheet[] = [];
    const preview = createSheetPreview({
      canvas: world.canvas as unknown as HTMLCanvasElement,
      animations: createCellAnimations(),
      getScene: () => state,
      onSheetClamped: (_, clamped) => clampedSheets.push(clamped),
    });
    preview.setCanvasSize({ width: 100, height: 150 });
    expect(clampedSheets).toHaveLength(1);
    expect(clampedSheets[0].cells[0].offsetXCellFraction).toBeLessThan(9);
  });
});
