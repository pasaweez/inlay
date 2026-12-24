import { PNG } from 'pngjs';

export interface PhotoFile {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

const CORNER_COLORS = [
  [255, 0, 0],
  [0, 255, 0],
  [0, 0, 255],
  [255, 255, 0],
];

// Every corner and both diagonals differ, so a flip, a turn, or a shift of one pixel changes the result.
function paint(x: number, y: number, width: number, height: number): number[] {
  const block = Math.round(Math.min(width, height) * 0.3);
  const right = x >= width - block;
  const bottom = y >= height - block;
  if ((x < block || right) && (y < block || bottom))
    return CORNER_COLORS[(right ? 1 : 0) + (bottom ? 2 : 0)];
  if (Math.abs((x % 100) - Math.floor(y / 4) + 50) % 100 < 6)
    return [20, 20, 20];
  return [
    64 + Math.round((140 * x) / width),
    64 + Math.round((120 * y) / height),
    120,
  ];
}

export function syntheticPhoto(
  name: string,
  widthPx: number,
  heightPx: number,
): PhotoFile {
  const image = new PNG({ width: widthPx, height: heightPx });
  for (let y = 0; y < heightPx; y++)
    for (let x = 0; x < widthPx; x++)
      image.data.set(
        [...paint(x, y, widthPx, heightPx), 255],
        (y * widthPx + x) * 4,
      );
  return { name, mimeType: 'image/png', buffer: PNG.sync.write(image) };
}

// Sizes that the old app stores unchanged.
export const LANDSCAPE = syntheticPhoto('landscape.png', 1500, 1000);
export const PORTRAIT = syntheticPhoto('portrait.png', 1000, 1500);
export const SQUARE = syntheticPhoto('square.png', 1200, 1200);
export const SECOND_LANDSCAPE = syntheticPhoto(
  'second-landscape.png',
  1200,
  800,
);
export const FOUR_PHOTOS = [LANDSCAPE, PORTRAIT, SQUARE, SECOND_LANDSCAPE];
// Larger than the 3000 pixels that a stored photo may have, and a ratio whose stored size is a pixel off.
// Made on demand, because they are slow to paint.
export const oversizedPhoto = () => syntheticPhoto('large.png', 4000, 2667);
export const oddRatioPhoto = () => syntheticPhoto('odd.png', 1200, 901);

export const NOT_AN_IMAGE: PhotoFile = {
  name: 'corrupt.jpg',
  mimeType: 'image/jpeg',
  buffer: Buffer.from('this is not an image'),
};
