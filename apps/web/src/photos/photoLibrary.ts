import { createId } from '../domain/project.ts';
import type { Photo, PhotoId, PhotoSource } from '../domain/types.ts';
import {
  createPhotoFromCanvas,
  decodeBitmap,
  readPhotoFile,
  type PhotoData,
} from './photoFiles.ts';
import { drawSample, SAMPLE_COUNT } from './samplePhotos.ts';

// As many as the Cells of the largest Layout.
const MAX_PREVIEW_BITMAP_COUNT = 16;
const PREVIEW_LONG_SIDE_PHOTO_PX = 1400;

type DecodedPhoto = ImageBitmap | HTMLCanvasElement;

export interface PhotoLibrary {
  getPhoto(photoId: PhotoId): Photo | undefined;
  getReadyPhotos(): readonly Photo[];
  /** Makes a Photo with status 'loading', so its Cell can be taken at once. */
  reservePhoto(fileName: string): PhotoId;
  /** Decodes, shrinks, and fills a reserved Photo. Rejects and removes it when the file is not readable. */
  loadPhotoFile(photoId: PhotoId, file: File): Promise<Photo>;
  /** Draws the four Samples and adds them to the Photo Library. It places none of them. */
  createSamplePhotos(): Promise<readonly Photo[]>;
  restorePhotos(photos: readonly Photo[]): void;
  clear(): void;
  /** Preview Bitmap, or the thumbnail until the bitmap is ready. */
  previewSource: PhotoSource;
  thumbnailSource: PhotoSource;
  /** Decodes each file and resizes it to its sizePhotoPx. Call close() after the export to free memory. */
  openFullSizeSource(
    photoIds: readonly PhotoId[],
  ): Promise<PhotoSource & { close(): void }>;
}

function closeBitmap(bitmap: DecodedPhoto): void {
  if ('close' in bitmap) bitmap.close();
}

/** Holds the decoded pictures that the Preview draws, the least used one first. */
function createPreviewBitmaps(onReady: () => void) {
  const bitmaps = new Map<PhotoId, DecodedPhoto>();
  const loadingBitmapIds = new Set<PhotoId>();

  async function load(photo: Photo): Promise<void> {
    const { file, sizePhotoPx } = photo;
    if (!file || !sizePhotoPx || loadingBitmapIds.has(photo.id)) return;
    loadingBitmapIds.add(photo.id);
    const shrinkRatio = Math.min(
      1,
      PREVIEW_LONG_SIDE_PHOTO_PX /
        Math.max(sizePhotoPx.width, sizePhotoPx.height),
    );
    const bitmap = await decodeBitmap(file, {
      width: Math.round(sizePhotoPx.width * shrinkRatio),
      height: Math.round(sizePhotoPx.height * shrinkRatio),
    });
    loadingBitmapIds.delete(photo.id);
    if (!bitmap) return;
    bitmaps.set(photo.id, bitmap);
    while (bitmaps.size > MAX_PREVIEW_BITMAP_COUNT) {
      const [oldestId, oldest] = bitmaps.entries().next().value!;
      bitmaps.delete(oldestId);
      closeBitmap(oldest);
    }
    onReady();
  }

  return {
    load,
    use(photoId: PhotoId): DecodedPhoto | undefined {
      const bitmap = bitmaps.get(photoId);
      if (bitmap) {
        bitmaps.delete(photoId);
        bitmaps.set(photoId, bitmap);
      }
      return bitmap;
    },
    clear() {
      bitmaps.forEach(closeBitmap);
      bitmaps.clear();
    },
  };
}

async function openFullSizeSource(
  getPhoto: (photoId: PhotoId) => Photo | undefined,
  photoIds: readonly PhotoId[],
): Promise<PhotoSource & { close(): void }> {
  const decoded = new Map<PhotoId, DecodedPhoto>();
  // One after the other, so that only one file is being decoded at a time.
  for (const photoId of new Set(photoIds)) {
    const photo = getPhoto(photoId);
    if (!photo?.file || !photo.sizePhotoPx) continue;
    const bitmap = await decodeBitmap(photo.file, photo.sizePhotoPx);
    if (bitmap) decoded.set(photoId, bitmap);
  }
  return {
    getPhoto,
    getImage: (photoId) => decoded.get(photoId) ?? null,
    close: () => decoded.forEach(closeBitmap),
  };
}

/** <img> elements, so that the Sheet Strip can draw a thumbnail without a decode of its own. */
function createThumbnailImages(onLoad: () => void) {
  const images = new Map<PhotoId, HTMLImageElement>();
  return {
    load(photoId: PhotoId, url: string) {
      const image = new Image();
      image.onload = onLoad;
      image.src = url;
      images.set(photoId, image);
    },
    /** null until the browser has loaded it. */
    get(photoId: PhotoId): HTMLImageElement | null {
      const image = images.get(photoId);
      return image?.complete ? image : null;
    },
    clear: () => images.clear(),
  };
}

async function drawSamplePhotos(
  addPhoto: (fileName: string, data: PhotoData) => Photo,
): Promise<readonly Photo[]> {
  const samples: Photo[] = [];
  for (let index = 0; index < SAMPLE_COUNT; index++) {
    const data = await createPhotoFromCanvas(drawSample(index));
    samples.push(addPhoto(`Sample ${index + 1}`, data));
  }
  return samples;
}

/** The pictures for the screen. The export decodes its own. */
function createPhotoSources(
  getPhoto: (photoId: PhotoId) => Photo | undefined,
  previewBitmaps: ReturnType<typeof createPreviewBitmaps>,
  thumbnailImages: ReturnType<typeof createThumbnailImages>,
): Pick<PhotoLibrary, 'previewSource' | 'thumbnailSource'> {
  const getThumbnail = (photoId: PhotoId) => thumbnailImages.get(photoId);
  return {
    previewSource: {
      getPhoto,
      getImage(photoId) {
        const bitmap = previewBitmaps.use(photoId);
        if (bitmap) return bitmap;
        const photo = getPhoto(photoId);
        // A Photo with only a thumbnail draws nothing here, as before.
        if (!photo?.file) return null;
        void previewBitmaps.load(photo);
        return getThumbnail(photoId);
      },
    },
    thumbnailSource: { getPhoto, getImage: getThumbnail },
  };
}

/** The Photos, and the ways one gets in. */
function createPhotoList(
  onPhotosChanged: () => void,
  thumbnailImages: ReturnType<typeof createThumbnailImages>,
) {
  const photos = new Map<PhotoId, Photo>();

  function putPhoto(photo: Photo): void {
    photos.set(photo.id, photo);
    if (photo.thumbnailUrl) thumbnailImages.load(photo.id, photo.thumbnailUrl);
    onPhotosChanged();
  }

  function fillPhoto(
    photoId: PhotoId,
    fileName: string,
    data: PhotoData,
  ): Photo {
    const photo: Photo = { id: photoId, fileName, status: 'ready', ...data };
    putPhoto(photo);
    return photo;
  }

  async function loadPhotoFile(photoId: PhotoId, file: File): Promise<Photo> {
    try {
      const data = await readPhotoFile(file);
      const reserved = photos.get(photoId);
      // A new Project cleared the Photo Library while the file loaded.
      if (!reserved) throw new Error('The Photo was removed');
      return fillPhoto(photoId, reserved.fileName, data);
    } catch (error) {
      photos.delete(photoId);
      onPhotosChanged();
      throw error;
    }
  }

  return { photos, putPhoto, fillPhoto, loadPhotoFile };
}

export function createPhotoLibrary(options: {
  /** A Photo was added, loaded, or removed, or a thumbnail is ready to draw. */
  onPhotosChanged: () => void;
  onPreviewBitmapReady: () => void;
}): PhotoLibrary {
  const thumbnailImages = createThumbnailImages(options.onPhotosChanged);
  const previewBitmaps = createPreviewBitmaps(options.onPreviewBitmapReady);
  const { photos, putPhoto, fillPhoto, loadPhotoFile } = createPhotoList(
    options.onPhotosChanged,
    thumbnailImages,
  );
  const getPhoto = (photoId: PhotoId) => photos.get(photoId);

  return {
    getPhoto,
    getReadyPhotos: () =>
      [...photos.values()].filter((photo) => photo.status === 'ready'),
    reservePhoto(fileName) {
      const id = createId('i');
      putPhoto({
        id,
        fileName,
        status: 'loading',
        sizePhotoPx: null,
        file: null,
        thumbnailUrl: null,
      });
      return id;
    },
    loadPhotoFile,
    createSamplePhotos: () =>
      drawSamplePhotos((fileName, data) =>
        fillPhoto(createId('i'), fileName, data),
      ),
    restorePhotos: (restored) => restored.forEach(putPhoto),
    clear() {
      previewBitmaps.clear();
      thumbnailImages.clear();
      photos.clear();
      options.onPhotosChanged();
    },
    ...createPhotoSources(getPhoto, previewBitmaps, thumbnailImages),
    openFullSizeSource: (photoIds) => openFullSizeSource(getPhoto, photoIds),
  };
}
