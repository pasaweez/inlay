import { describe, expect, it } from 'vitest';
import type { Adjustments } from '../domain/types.ts';
import { createRandom, loadOldGeometry } from '../geometry/cases.testing.ts';
import { toOldAdjustments } from '../geometry/oldDrawing.testing.ts';
import { OLD_APP_SOURCE } from '../geometry/oldSource.testing.ts';
import { adjustPixels } from './adjustPixels.ts';

function createContext(pixels: Uint8ClampedArray) {
  const written: Uint8ClampedArray[] = [];
  let reads = 0;
  const context = {
    canvas: { width: pixels.length / 4, height: 1 },
    getImageData: () => {
      reads++;
      return { data: pixels.slice() };
    },
    putImageData: ({ data }: ImageData) => written.push(data),
  };
  return {
    context: context as unknown as CanvasRenderingContext2D,
    written,
    getReadCount: () => reads,
  };
}

describe('adjustPixels against the old app', () => {
  it('gives the same bytes for many levels', () => {
    const old = loadOldGeometry(OLD_APP_SOURCE);
    const random = createRandom(41);
    const level = () => (random() < 0.3 ? 0 : Math.round(random() * 200) - 100);
    const pixels = Uint8ClampedArray.from({ length: 4 * 4000 }, (_, i) =>
      i % 4 === 3 && random() < 0.1 ? 0 : Math.floor(random() * 256),
    );
    for (let run = 0; run < 600; run++) {
      const adjustments: Adjustments = {
        contrast: level(),
        brightness: level(),
        blackPoint: level(),
        saturation: level(),
        warmth: level(),
        tint: level(),
      };
      old.setScene({
        project: { adj: toOldAdjustments(adjustments) },
      } as Parameters<typeof old.setScene>[0]);
      const theirs = createContext(pixels);
      old.adjust(theirs.context, 4000, 1);
      const ours = createContext(pixels);
      adjustPixels(ours.context, adjustments);
      expect(ours.written).toEqual(theirs.written);
    }
  }, 60_000);

  it('reads nothing when every level is 0', () => {
    const { context, getReadCount, written } = createContext(
      new Uint8ClampedArray(4),
    );
    adjustPixels(context, {
      contrast: 0,
      brightness: 0,
      blackPoint: 0,
      saturation: 0,
      warmth: 0,
      tint: 0,
    });
    expect(getReadCount()).toBe(0);
    expect(written).toEqual([]);
  });
});
