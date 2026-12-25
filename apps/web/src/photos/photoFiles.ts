// Turns files and canvases into what a Photo holds, and decodes it again.
import { MAX_PHOTO_SIDE_PHOTO_PX } from '../domain/catalog.ts';
import type { Photo, SizePhotoPx } from '../domain/types.ts';

const FILE_JPEG_QUALITY = 0.92;
const THUMBNAIL_SHORT_SIDE_PHOTO_PX = 160;
const THUMBNAIL_JPEG_QUALITY = 0.72;

export type PhotoData = Pick<Photo, 'file' | 'thumbnailUrl'> & {
  sizePhotoPx: SizePhotoPx;
};

/**
 * Rejects when the browser cannot open the file.
 * An <img> decodes here, not createImageBitmap: the saved bytes must be the old ones.
 */
export async function readPhotoFile(file: File): Promise<PhotoData> {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
  // Shrunk, because large photos use up the memory of an iPhone.
  const shrinkRatio = Math.min(
    1,
    MAX_PHOTO_SIDE_PHOTO_PX / Math.max(image.naturalWidth, image.naturalHeight),
  );
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.naturalWidth * shrinkRatio);
  canvas.height = Math.round(image.naturalHeight * shrinkRatio);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return createPhotoFromCanvas(canvas);
}

/** Empties the canvas when done. */
export async function createPhotoFromCanvas(
  canvas: HTMLCanvasElement,
): Promise<PhotoData> {
  const file = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', FILE_JPEG_QUALITY),
  );
  const thumbnail = document.createElement('canvas');
  const thumbnailRatio =
    THUMBNAIL_SHORT_SIDE_PHOTO_PX / Math.min(canvas.width, canvas.height);
  thumbnail.width = Math.max(1, Math.round(canvas.width * thumbnailRatio));
  thumbnail.height = Math.max(1, Math.round(canvas.height * thumbnailRatio));
  thumbnail
    .getContext('2d')!
    .drawImage(canvas, 0, 0, thumbnail.width, thumbnail.height);
  // Frees the memory now, not at the next garbage collection.
  canvas.width = canvas.height = 1;
  return {
    file,
    // Worked out from the thumbnail, so it can be some pixels off. A known bug, but exported pixels depend on it.
    sizePhotoPx: {
      width: Math.round(thumbnail.width / thumbnailRatio),
      height: Math.round(thumbnail.height / thumbnailRatio),
    },
    thumbnailUrl: thumbnail.toDataURL('image/jpeg', THUMBNAIL_JPEG_QUALITY),
  };
}

/** Three ways, one after the other, for older browsers. null when all fail. */
export async function decodeBitmap(
  file: Blob,
  size: SizePhotoPx,
): Promise<ImageBitmap | HTMLCanvasElement | null> {
  try {
    return await createImageBitmap(file, {
      resizeWidth: size.width,
      resizeHeight: size.height,
      resizeQuality: 'high',
    });
  } catch {
    // Some browsers refuse the resize options.
  }
  try {
    return await createImageBitmap(file);
  } catch {
    // Some browsers cannot decode a Blob this way.
  }
  return decodeWithImage(file, size);
}

async function decodeWithImage(
  file: Blob,
  size: SizePhotoPx,
): Promise<HTMLCanvasElement | null> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    canvas.getContext('2d')!.drawImage(image, 0, 0, size.width, size.height);
    return canvas;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
