import { ADJUSTMENT_IDS } from '../domain/catalog.ts';
import type { Adjustments } from '../domain/types.ts';

/** Changes the pixels of the canvas in place. Does nothing when every level is 0. */
export function adjustPixels(
  context: CanvasRenderingContext2D,
  adjustments: Adjustments,
): void {
  // Reading the pixels back is slow, so do not do it for nothing.
  if (!ADJUSTMENT_IDS.some((id) => adjustments[id])) return;
  const { width, height } = context.canvas;
  const imageData = context.getImageData(0, 0, width, height);
  adjustColors(imageData.data, adjustments);
  context.putImageData(imageData, 0, 0);
}

function adjustColors(data: Uint8ClampedArray, adjustments: Adjustments) {
  const tone = createToneTable(adjustments);
  const warmthShift = adjustments.warmth * 0.5;
  const tintShift = adjustments.tint * 0.5;
  const saturationRatio = 1 + adjustments.saturation / 100;
  const toTone = (value: number) =>
    tone[value < 0 ? 0 : value > 255 ? 255 : value | 0];

  for (let i = 0; i < data.length; i += 4) {
    // Fully transparent pixels have no color to change.
    if (!data[i + 3]) continue;
    let red = toTone(data[i] + warmthShift);
    let green = toTone(data[i + 1] - tintShift);
    let blue = toTone(data[i + 2] - warmthShift);
    if (saturationRatio !== 1) {
      const luma = 0.299 * red + 0.587 * green + 0.114 * blue;
      red = luma + (red - luma) * saturationRatio;
      green = luma + (green - luma) * saturationRatio;
      blue = luma + (blue - luma) * saturationRatio;
    }
    data[i] = red;
    data[i + 1] = green;
    data[i + 2] = blue;
  }
}

/** Contrast, brightness, and black point, for each of the 256 levels of a channel. */
function createToneTable(adjustments: Adjustments): Uint8ClampedArray {
  const table = new Uint8ClampedArray(256);
  const contrast = adjustments.contrast * 1.2;
  const contrastRatio = (259 * (contrast + 255)) / (255 * (259 - contrast));
  const blackPoint = adjustments.blackPoint * 0.6;
  const brightnessShift = adjustments.brightness * 0.8;
  for (let value = 0; value < 256; value++) {
    const contrasted = contrastRatio * (value + brightnessShift - 128) + 128;
    // Above 0 the black point crushes shadows. Below 0 it lifts them.
    table[value] =
      blackPoint > 0
        ? ((contrasted - blackPoint) * 255) / (255 - blackPoint)
        : blackPoint < 0
          ? -blackPoint + (contrasted * (255 + blackPoint)) / 255
          : contrasted;
  }
  return table;
}
