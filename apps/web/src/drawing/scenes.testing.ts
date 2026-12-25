/** Projects that the old and the new drawing code both draw. */
import { NEUTRAL_ADJUSTMENTS } from '../domain/catalog.ts';
import type {
  Adjustments,
  Photo,
  PhotoSource,
  Sheet,
  SheetStyle,
} from '../domain/types.ts';
import {
  createRandom,
  EDGE_ALLOWANCES,
  everyStyle,
  LAYOUT_IDS,
  randomCell,
} from '../geometry/cases.testing.ts';
import type { OldPhoto } from '../geometry/oldDrawing.testing.ts';
import { getLayout } from '../domain/catalog.ts';

export const PHOTO_SIZES = [
  { width: 3000, height: 2000 },
  { width: 1999, height: 3000 },
  { width: 1000, height: 1000 },
];
/** '3' is a Photo that still loads. '4' is gone from the library. */
const PHOTO_IDS = ['0', '1', '2', '3', '4', null];

export const images = new Map(
  PHOTO_SIZES.map((_, i) => [String(i), { image: `photo${i}` }]),
);

export const photos: PhotoSource = {
  getPhoto(id) {
    if (id === '3')
      return { id, status: 'loading', sizePhotoPx: null } as Photo;
    const sizePhotoPx = PHOTO_SIZES[Number(id)];
    return sizePhotoPx && ({ id, status: 'ready', sizePhotoPx } as Photo);
  },
  getImage: (id) => (images.get(id) ?? null) as CanvasImageSource | null,
};

export function fillOldImages(oldImages: Map<string, OldPhoto>) {
  PHOTO_SIZES.forEach(({ width, height }, i) =>
    oldImages.set(String(i), { w: width, h: height, status: 'ready' }),
  );
  oldImages.set('3', { status: 'loading' });
}

export interface Scene {
  sheet: Sheet;
  sheetStyle: SheetStyle;
  adjustments: Adjustments;
  edgeAllowance: (typeof EDGE_ALLOWANCES)[number];
  photos: PhotoSource;
}

export function* everyScene(count: number): Generator<Scene> {
  const random = createRandom(23);
  const styles = [...everyStyle()];
  const pick = <T>(values: readonly T[]) =>
    values[Math.floor(random() * values.length)];
  for (let i = 0; i < count; i++) {
    // Each layout in turn, with a random style.
    const layoutId = LAYOUT_IDS[i % LAYOUT_IDS.length];
    const cells = getLayout(layoutId).cellRectsLayoutFraction.map(() =>
      randomCell(random, pick(PHOTO_IDS)),
    );
    yield {
      sheet: { id: 's', layoutId, cells },
      sheetStyle: { ...pick(styles), backgroundColor: '#f3efe6' },
      adjustments:
        random() < 0.8
          ? NEUTRAL_ADJUSTMENTS
          : {
              contrast: 15,
              brightness: -20,
              blackPoint: pick([8, -30]),
              saturation: pick([0, 12]),
              warmth: 30,
              tint: -40,
            },
      edgeAllowance: pick(EDGE_ALLOWANCES),
      photos,
    };
  }
}
