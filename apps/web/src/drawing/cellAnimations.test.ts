import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCell } from '../domain/project.ts';
import {
  createCellAnimations,
  getRunningCellAnimations,
} from './cellAnimations.ts';
import { easeOutCubic, isMotionReduced } from './motion.ts';

let nowMs = 0;
let reducesMotion = false;
beforeEach(() => {
  nowMs = 1000;
  reducesMotion = false;
  vi.stubGlobal('performance', { now: () => nowMs });
  vi.stubGlobal('matchMedia', () => ({ matches: reducesMotion }));
});
afterEach(() => vi.unstubAllGlobals());

const RECT = { x: 0, y: 0, width: 0.5, height: 0.5 };

function create() {
  const animations = createCellAnimations();
  return { animations, running: getRunningCellAnimations(animations) };
}

describe('motion', () => {
  it('eases out and stays from 0 to 1', () => {
    expect([-1, 0, 0.5, 1, 2].map(easeOutCubic)).toEqual([0, 0, 0.875, 1, 1]);
  });

  it('reads the system setting each time', () => {
    expect(isMotionReduced()).toBe(false);
    reducesMotion = true;
    expect(isMotionReduced()).toBe(true);
  });
});

describe('Cell Animations', () => {
  it('runs a move until its end, then forgets it', () => {
    const { animations, running } = create();
    animations.moveCell('s', 1, RECT, 200);
    nowMs = 1100;
    expect(running.getCellChange('s', 1, nowMs)).toMatchObject({
      fromRect: RECT,
      isFade: false,
      progressRatio: 0.875,
    });
    expect(running.getCellChange('s', 0, nowMs)).toBeNull();
    expect(running.getCellChange('s', 1, 1200)).toBeNull();
    expect(running.getCellChange('s', 1, nowMs)).toBeNull();
  });

  it('replaces a move with a fade, and keeps the Photo Transform apart', () => {
    const { animations, running } = create();
    const from = createCell('fit');
    animations.moveCell('s', 0, RECT, 200);
    animations.changePhotoTransform('s', 0, from, 200);
    animations.fadeInCell('s', 0, 200);
    expect(running.getCellChange('s', 0, nowMs)).toMatchObject({
      fromRect: null,
      isFade: true,
      progressRatio: 0,
    });
    expect(running.getTransformChange('s', 0, nowMs)).toMatchObject({
      fromTransform: from,
    });
  });

  it('keeps a Cell hidden until its Photo is ready', () => {
    const { animations, running } = create();
    animations.fadeInCellWhenPhotoReady('s', 0, 'a', 200);
    nowMs = 60_000;
    animations.markPhotoReady('b');
    expect(running.getCellChange('s', 0, nowMs)?.progressRatio).toBe(0);
    animations.markPhotoReady('a');
    expect(running.getCellChange('s', 0, nowMs + 100)?.progressRatio).toBe(
      0.875,
    );
  });

  it('ends at once with reduced motion, and clear() removes all', () => {
    const { animations, running } = create();
    animations.moveCell('s', 0, RECT, 200);
    reducesMotion = true;
    expect(running.getCellChange('s', 0, nowMs)).toBeNull();
    reducesMotion = false;
    animations.moveCell('s', 0, RECT, 200);
    animations.changePhotoTransform('s', 0, createCell('fill'), 200);
    animations.clear();
    expect(running.getCellChange('s', 0, nowMs)).toBeNull();
    expect(running.getTransformChange('s', 0, nowMs)).toBeNull();
  });
});
