// Data as earlier versions of the old app wrote it. The short names are the stored format,
// which the new app must keep reading.
import { LANDSCAPE, PORTRAIT } from '../photos.ts';
import type { StorageSnapshot } from '../storage.ts';

const THUMBNAIL = `data:image/png;base64,${PORTRAIT.buffer.toString('base64')}`;
const cell = (img: string | null, extra: Record<string, unknown> = {}) => ({
  img,
  ox: 0,
  oy: 0,
  s: 1,
  rot: 0,
  fx: false,
  fy: false,
  ...extra,
});

/**
 * One project with every old form: `pad` instead of `m`, a paper size that no longer exists, cells
 * without `fit`, a photo kept as a Blob, a photo with only a thumbnail, a cell that points at a photo
 * that is gone, and a current sheet out of range.
 */
export const LEGACY_PROJECT: StorageSnapshot = {
  localStorage: {},
  project: {
    version: 2,
    sheets: [
      {
        id: 's1',
        layoutId: 'g4',
        cells: [
          cell('blobPhoto', { s: 1.5 }),
          cell('gonePhoto'),
          cell('thumbnailOnly'),
          cell(null),
        ],
      },
    ],
    cur: 5,
    style: {
      pad: 5,
      gap: 2,
      radius: 1,
      bg: '#f3efe6',
      size: 'letter',
      mMode: 'all',
    },
    adj: { contrast: 10 },
  },
  images: {
    blobPhoto: {
      w: 1500,
      h: 1000,
      name: 'from-blob.png',
      thumb: THUMBNAIL,
      blobBase64: LANDSCAPE.buffer.toString('base64'),
    },
    thumbnailOnly: {
      w: 1000,
      h: 1500,
      name: 'preview-only.png',
      thumb: THUMBNAIL,
    },
  },
};

export const LEGACY_TEMPLATES: StorageSnapshot = {
  localStorage: {
    'collage.templates.v1': JSON.stringify([
      { id: 'told', name: 'Old padding', layoutId: 'one', style: { pad: 2 } },
    ]),
  },
  images: {},
};

/** A template file from an old version, with one entry for a layout that no longer exists. */
export const LEGACY_TEMPLATE_FILE = JSON.stringify([
  {
    name: 'Old file',
    layoutId: 'v2',
    style: { pad: 6, size: 'unknown' },
    adj: { warmth: 5 },
    cells: [{ s: 2 }],
  },
  { name: 'Gone layout', layoutId: 'nope', style: {} },
]);
