import { clampNumber } from '../domain/numbers.ts';

export function isMotionReduced(): boolean {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function easeOutCubic(progressRatio: number): number {
  return 1 - Math.pow(1 - clampNumber(progressRatio, 0, 1), 3);
}
