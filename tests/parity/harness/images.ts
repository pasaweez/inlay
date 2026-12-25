import { writeFileSync } from 'node:fs';
import type { TestInfo } from '@playwright/test';
import { PNG } from 'pngjs';
import { expectParity } from './known-differences.ts';

export const decodePng = (bytes: Buffer) => PNG.sync.read(bytes);

export function pixelAt(bytes: Buffer, xFraction: number, yFraction: number) {
  const image = decodePng(bytes);
  const x = Math.floor(xFraction * (image.width - 1));
  const y = Math.floor(yFraction * (image.height - 1));
  const offset = (y * image.width + x) * 4;
  return [...image.data.subarray(offset, offset + 3)];
}

function differenceImage(
  reference: PNG,
  candidate: PNG,
  allowedLevels: number,
) {
  const output = new PNG({ width: reference.width, height: reference.height });
  let changedPixels = 0;
  for (let offset = 0; offset < reference.data.length; offset += 4) {
    let changed = false;
    for (let channel = offset; channel < offset + 4; channel++)
      if (
        Math.abs(reference.data[channel] - candidate.data[channel]) >
        allowedLevels
      )
        changed = true;
    if (changed) changedPixels++;
    const grey = reference.data[offset] >> 2;
    output.data.set(
      changed ? [255, 0, 255, 255] : [grey, grey, grey, 255],
      offset,
    );
  }
  return { changedPixels, png: PNG.sync.write(output) };
}

/**
 * Chromium blends the edges of the letters in the top bar on a phone 1 or 2 levels of 255 differently in
 * the new page. Nobody can see that. Only for screenshots: exported pictures must be equal.
 */
export const SCREENSHOT_ALLOWED_LEVELS = 2;

/** Exact pixel equality, unless `allowedLevels` says how far a color channel may be off. */
export async function expectSamePixels(
  testInfo: TestInfo,
  name: string,
  reference: Buffer,
  candidate: Buffer,
  allowedLevels = 0,
) {
  const first = decodePng(reference);
  const second = decodePng(candidate);
  const sameSize =
    first.width === second.width && first.height === second.height;
  const difference = sameSize
    ? differenceImage(first, second, allowedLevels)
    : null;
  if (!sameSize || difference!.changedPixels > 0) {
    const images = {
      reference,
      candidate,
      ...(difference ? { difference: difference.png } : {}),
    };
    for (const [kind, body] of Object.entries(images)) {
      const path = testInfo.outputPath(
        `${name}-${kind}.png`.replaceAll(' ', '-'),
      );
      writeFileSync(path, body);
      await testInfo.attach(`${name}-${kind}`, {
        path,
        contentType: 'image/png',
      });
    }
  }
  const summary = sameSize
    ? `${difference!.changedPixels} changed pixels`
    : `size ${first.width}x${first.height} against ${second.width}x${second.height}`;
  expectParity('pixels', name, summary, '0 changed pixels');
}

/** Pixel size from the frame header, and density from the JFIF header. */
export function readJpegInfo(bytes: Buffer) {
  const isJfif = bytes.toString('latin1', 6, 10) === 'JFIF';
  const dpi =
    isJfif && bytes[13] === 1
      ? [bytes.readUInt16BE(14), bytes.readUInt16BE(16)]
      : null;
  for (
    let at = 2;
    at + 9 < bytes.length;
    at += 2 + bytes.readUInt16BE(at + 2)
  ) {
    const marker = bytes[at + 1];
    if (marker >= 0xc0 && marker <= 0xc3)
      return {
        width: bytes.readUInt16BE(at + 7),
        height: bytes.readUInt16BE(at + 5),
        dpi,
      };
  }
  throw new Error('Not a JPEG with a frame header');
}
