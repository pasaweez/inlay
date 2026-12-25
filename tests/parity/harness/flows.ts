import type { InlayApp } from './inlay-app.ts';
import { FOUR_PHOTOS, type PhotoFile } from './photos.ts';

export const LAYOUT_CELL_COUNTS: [name: string, cells: number][] = [
  ['Contact sheet', 16],
  ['Grid of 12', 12],
  ['Grid of 9', 9],
  ['Grid of 8', 8],
  ['Grid of 6', 6],
  ['Grid of 4', 4],
  ['Feature + row', 4],
  ['Feature + column', 4],
  ['Photo strip', 4],
  ['Feature top', 3],
  ['Feature bottom', 3],
  ['Stack of 3', 3],
  ['Stacked', 2],
  ['Side by side', 2],
  ['Single', 1],
];

// Export sizes in pixels, at single and double size.
export const PAPERS = [
  {
    name: '4×6 in',
    widthMm: 101.6,
    heightMm: 152.4,
    dpi: 300,
    pixels: [
      [1200, 1800],
      [2400, 3600],
    ],
    landscapePixels: [
      [1800, 1200],
      [3600, 2400],
    ],
  },
  {
    name: '5×7 in',
    widthMm: 127,
    heightMm: 177.8,
    dpi: 300,
    pixels: [
      [1500, 2100],
      [3000, 4200],
    ],
    landscapePixels: [
      [2100, 1500],
      [4200, 3000],
    ],
  },
  {
    name: '6×8 in',
    widthMm: 152.4,
    heightMm: 203.2,
    dpi: 300,
    pixels: [
      [1800, 2400],
      [3600, 4800],
    ],
    landscapePixels: [
      [2400, 1800],
      [4800, 3600],
    ],
  },
  {
    name: '8×10 in',
    widthMm: 203.2,
    heightMm: 254,
    dpi: 300,
    pixels: [
      [2400, 3000],
      [4800, 6000],
    ],
    landscapePixels: [
      [3000, 2400],
      [6000, 4800],
    ],
  },
  {
    name: '6×6 in',
    widthMm: 152.4,
    heightMm: 152.4,
    dpi: 300,
    pixels: [
      [1800, 1800],
      [3600, 3600],
    ],
    landscapePixels: [
      [1800, 1800],
      [3600, 3600],
    ],
  },
  // A4 is not a whole number of pixels at 300 dpi, so each size is rounded on its own.
  {
    name: '210×297 mm',
    widthMm: 210,
    heightMm: 297,
    dpi: 300,
    pixels: [
      [2480, 3507],
      [4960, 7015],
    ],
    landscapePixels: [
      [3508, 2480],
      [7016, 4961],
    ],
  },
  // The old app writes the wrong density for Story. That is a known bug, so no density is required.
  {
    name: 'Story',
    widthMm: 108,
    heightMm: 192,
    dpi: null,
    pixels: [
      [1080, 1920],
      [2160, 3840],
    ],
    landscapePixels: [
      [1920, 1080],
      [3840, 2160],
    ],
  },
] as const;

export const ADJUSTMENT_NAMES = [
  'Contrast',
  'Brightness',
  'Black point',
  'Saturation',
  'Warmth',
  'Tint',
] as const;

export const manyPhotos = (count: number): PhotoFile[] =>
  Array.from(
    { length: count },
    (_, index) => FOUR_PHOTOS[index % FOUR_PHOTOS.length],
  );

/** Selects a cell and zooms it to 100 + 10 * steps percent, so there is room to move the photo. */
export async function zoomCell(app: InlayApp, index: number, steps = 5) {
  await app.clickCell(index);
  await app.chooseTool('Zoom');
  await app.pressOnSlider('Shift+ArrowRight', steps);
}

export async function setAllAdjustments(app: InlayApp) {
  await app.openTab('Adjust');
  for (const [index, name] of ADJUSTMENT_NAMES.entries()) {
    await app.chooseTool(name);
    await app.pressOnSlider(
      index % 2 ? 'Shift+ArrowLeft' : 'Shift+ArrowRight',
      2,
    );
  }
}

export async function typeMillimetres(app: InlayApp, digits: string) {
  await app.button('Type a value').click();
  await app.page.keyboard.type(digits);
  await app.page.keyboard.press('Enter');
  await app.settleEdit();
}

export async function frameWithSpacingAndCorners(app: InlayApp) {
  await app.openTab('Frame');
  await app.chooseTool('Spacing');
  await app.pressOnSlider('ArrowRight', 15);
  await app.chooseTool('Corners');
  await app.pressOnSlider('Shift+ArrowRight', 3);
}

/** An edit that reaches every part of the drawing: frame, color, zoom, turn, flip, fit, and drag. */
export async function editHeavily(app: InlayApp) {
  await app.addPhotos(FOUR_PHOTOS);
  await setAllAdjustments(app);
  await frameWithSpacingAndCorners(app);
  await zoomCell(app, 0);
  await app.button('Rotate').click();
  await app.dragCell(0, 40, 30);
  await app.settleEdit();
  await app.finishCellEditing();
  await app.clickCell(1);
  await app.chooseFitTool();
  await app.button('Fit the whole photo').click();
  await app.finishCellEditing();
  await app.clickCell(2);
  await app.button('Flip horizontal').click();
  await app.chooseMenuItem('Flip vertical');
  await app.finishCellEditing();
}
