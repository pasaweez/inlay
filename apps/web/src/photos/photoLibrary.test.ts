import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Photo } from '../domain/types.ts';
import { createOldPreview } from './oldApp.testing.ts';
import { createPhotoLibrary } from './photoLibrary.ts';

/** The size that a decode asked for, and a note of each close(). */
let closed: string[] = [];
let decodes: string[] = [];

beforeEach(() => {
  closed = [];
  decodes = [];
  vi.stubGlobal(
    'Image',
    class {
      complete = true;
      onload: (() => void) | null = null;
      src = '';
    },
  );
  vi.stubGlobal(
    'createImageBitmap',
    async (
      file: Blob,
      options: { resizeWidth: number; resizeHeight: number },
    ) => {
      const name = await file.text();
      decodes.push(`${name} ${options.resizeWidth}x${options.resizeHeight}`);
      return { name, close: () => closed.push(name) };
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

const PHOTOS: Photo[] = Array.from({ length: 20 }, (_, index) => ({
  id: `p${index}`,
  fileName: `${index}.jpg`,
  status: 'ready',
  sizePhotoPx: { width: index ? 3000 : 900, height: index ? 2000 : 1234 },
  file: new Blob([`p${index}`]),
  thumbnailUrl: `data:${index}`,
}));

const nameOf = (image: unknown) =>
  (image as { name?: string } | null)?.name ??
  (image as { src?: string } | null)?.src ??
  null;

// 17 and more Photos, with some used again, so that the order of use matters.
const VISITS = [
  ...Array.from({ length: 16 }, (_, index) => index),
  0,
  1,
  16,
  2,
  17,
  0,
  18,
  3,
  19,
  1,
];

async function visit(getImage: (photoId: string) => unknown) {
  const seen: unknown[] = [];
  for (const index of VISITS) {
    seen.push(nameOf(getImage(`p${index}`)));
    await new Promise((resolve) => setTimeout(resolve, 1));
    seen.push(nameOf(getImage(`p${index}`)));
  }
  return { seen, closed: [...closed], decodes: [...decodes] };
}

function createLibrary() {
  const onPhotosChanged = vi.fn();
  const onPreviewBitmapReady = vi.fn();
  const library = createPhotoLibrary({ onPhotosChanged, onPreviewBitmapReady });
  return { library, onPhotosChanged, onPreviewBitmapReady };
}

describe('photoLibrary', () => {
  it('keeps the same 16 Preview Bitmaps as the old app', async () => {
    const old = await visit(
      createOldPreview(
        new Map(
          PHOTOS.map((photo) => [
            photo.id,
            {
              w: photo.sizePhotoPx!.width,
              h: photo.sizePhotoPx!.height,
              blob: photo.file,
              timg: { complete: true, src: photo.thumbnailUrl },
            },
          ]),
        ),
      ),
    );
    closed = [];
    decodes = [];
    const { library } = createLibrary();
    library.restorePhotos(PHOTOS);
    const result = await visit((id) => library.previewSource.getImage(id));
    expect(result).toStrictEqual(old);
    expect(result.closed.length).toBeGreaterThan(3);
    library.clear();
    expect(closed.length).toBe(result.closed.length + 16);
  });

  it('draws nothing in the Preview for a Photo with only a thumbnail, as the old app', () => {
    const old = createOldPreview(
      new Map([['p0', { timg: { complete: true } }]]),
    );
    expect(old('p0')).toBeNull();
    const { library } = createLibrary();
    library.restorePhotos([{ ...PHOTOS[0], file: null }]);
    expect(library.previewSource.getImage('p0')).toBeNull();
    expect(nameOf(library.thumbnailSource.getImage('p0'))).toBe('data:0');
  });

  it('reserves a Photo, and lists it only when it is ready', () => {
    const { library, onPhotosChanged } = createLibrary();
    const id = library.reservePhoto('a.jpg');
    expect(id).toMatch(/^i/);
    expect(library.getPhoto(id)).toStrictEqual({
      id,
      fileName: 'a.jpg',
      status: 'loading',
      sizePhotoPx: null,
      file: null,
      thumbnailUrl: null,
    });
    expect(library.getReadyPhotos()).toStrictEqual([]);
    expect(onPhotosChanged).toHaveBeenCalledTimes(1);
  });

  it('removes a Photo whose file cannot be read', async () => {
    vi.stubGlobal(
      'Image',
      class {
        decode = () => Promise.reject(new Error('broken'));
      },
    );
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    const { library } = createLibrary();
    const id = library.reservePhoto('a.jpg');
    await expect(
      library.loadPhotoFile(id, new File(['x'], 'a.jpg')),
    ).rejects.toThrow('broken');
    expect(library.getPhoto(id)).toBeUndefined();
  });

  it('decodes each file once at its own size for an export, and closes all', async () => {
    const { library } = createLibrary();
    library.restorePhotos(PHOTOS);
    const source = await library.openFullSizeSource(['p0', 'p1', 'p0', 'no']);
    expect(decodes).toStrictEqual(['p0 900x1234', 'p1 3000x2000']);
    expect(nameOf(source.getImage('p1'))).toBe('p1');
    expect(source.getImage('no')).toBeNull();
    source.close();
    expect(closed).toStrictEqual(['p0', 'p1']);
  });
});
