import { manyPhotos, zoomCell } from '../harness/flows.ts';
import { pixelAt } from '../harness/images.ts';
import type { CellState } from '../harness/app-adapter.ts';
import type { InlayApp } from '../harness/inlay-app.ts';
import {
  FOUR_PHOTOS,
  LANDSCAPE,
  NOT_AN_IMAGE,
  PORTRAIT,
  SQUARE,
  syntheticPhoto,
} from '../harness/photos.ts';
import { openTemplates, useTemplate } from '../harness/templates.ts';
import { expect, test } from '../harness/test.ts';

const transform = ({
  photoNumber,
  photoFileName: _photoFileName,
  ...rest
}: CellState) => (photoNumber === null ? null : rest);
const transforms = async (app: InlayApp) => (await app.cells()).map(transform);
const isFilled = async (app: InlayApp) =>
  (await app.cells()).map((cell) => cell.photoNumber !== null);
const fileNames = async (app: InlayApp) =>
  (await app.read('readPhotos')).map((photo) => photo.fileName);

async function chooseFit(app: InlayApp, name: string) {
  await app.chooseFitTool();
  await app.button(name).click();
}

/** Zoomed, turned, mirrored, fitted, and moved: every value differs from a new cell. */
async function editUnevenly(app: InlayApp, index: number) {
  await app.clickCell(index);
  await app.button('Rotate').click();
  await app.button('Flip horizontal').click();
  await chooseFit(app, 'Fit the whole photo');
  await app.chooseTool('Zoom');
  await app.pressOnSlider('Shift+ArrowRight', 7);
  await app.dragCell(index, 17, 23);
  await app.finishCellEditing();
}

test.describe('transforms', () => {
  test('Swap moves the whole cell, not only the photo', async ({ openApp }) => {
    const app = await openApp();
    await app.addPhotos(FOUR_PHOTOS);
    await editUnevenly(app, 0);
    const [first, second] = await transforms(app);
    const before = await app.exportImage();
    await app.clickCell(0);
    await app.chooseTool('Swap');
    await app.clickCell(1);
    expect((await transforms(app)).slice(0, 2)).toEqual([second, first]);
    await app.finishCellEditing();
    expect((await app.exportImage()).equals(before)).toBe(false);
  });

  test('a flip is applied before the turn', async ({ openApp }) => {
    const app = await openApp();
    await app.choosePaper('6×6 in');
    await app.chooseLayout('Single');
    await app.addPhotos([SQUARE]);
    await app.clickCell(0);
    await app.button('Rotate').click();
    await app.button('Flip horizontal').click();
    await app.finishCellEditing();
    const image = await app.exportImage();
    const corner = (x: number, y: number) => {
      const [red, green, blue] = pixelAt(image, x, y).map(
        (level) => level > 128,
      );
      if (red) return green ? 'yellow' : 'red';
      return green ? 'green' : blue ? 'blue' : 'none';
    };
    // The turned photo upside down, not left to right.
    expect([
      corner(0.1, 0.1),
      corner(0.9, 0.1),
      corner(0.1, 0.9),
      corner(0.9, 0.9),
    ]).toEqual(['red', 'blue', 'green', 'yellow']);
  });

  test('Align means the same side for a photo smaller than its cell', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos([LANDSCAPE, syntheticPhoto('narrow.png', 500, 1500)]);
    const offsets = async (index: number) => {
      const cell = await app.cell(index);
      return [cell.offsetXCellFraction, cell.offsetYCellFraction];
    };
    for (const [index, side, axis, sign] of [
      [0, 'Top', 1, -1],
      [0, 'Bottom', 1, 1],
      [1, 'Left', 0, -1],
      [1, 'Right', 0, 1],
    ] as const) {
      await app.clickCell(index);
      if ((await app.cell(index)).fitMode === 'fill')
        await chooseFit(app, 'Fit the whole photo');
      await app.chooseTool('Align');
      await app.button(side).click();
      expect(Math.sign((await offsets(index))[axis]), side).toBe(sign);
      await app.finishCellEditing();
    }
  });

  test('a template without transforms gives its fit to every cell', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos(FOUR_PHOTOS);
    await editUnevenly(app, 0);
    await zoomCell(app, 1);
    await app.finishCellEditing();
    await openTemplates(app);
    await useTemplate(app, 'Brother Glossy');
    const [turned, zoomed] = await app.cells();
    expect(turned).toMatchObject({
      fitMode: 'fill',
      zoomRatio: 1,
      offsetXCellFraction: 0,
      offsetYCellFraction: 0,
      rotationDeg: 270,
      isFlippedHorizontally: true,
    });
    // This cell already had the fit of the template, so it keeps its zoom.
    expect(zoomed.zoomRatio).toBe(1.5);
  });
});

test.describe('placing photos', () => {
  async function replacePhoto(app: InlayApp, names: (typeof SQUARE)[]) {
    await app.button('More').click();
    await app.chooseFiles(
      app.page.getByRole('menuitem', { name: 'Replace photo' }),
      names,
    );
    await app.waitUntilIdle();
  }

  test('Replace keeps turn, flip, and fit, and starts offset and zoom again', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos([LANDSCAPE]);
    await editUnevenly(app, 0);
    const before = await app.cell(0);
    expect(before.zoomRatio).not.toBe(1);
    await app.clickCell(0);
    await replacePhoto(app, [SQUARE, PORTRAIT]);
    expect(transform(await app.cell(0))).toEqual({
      ...transform(before),
      zoomRatio: 1,
      offsetXCellFraction: 0,
      offsetYCellFraction: 0,
    });
    // Only the first file replaces. The next one takes the next empty cell.
    expect(await isFilled(app)).toEqual([true, true, false, false]);
    expect((await app.cell(1)).rotationDeg).toBe(0);
  });

  test('photos that do not fit get a new sheet right after the full one', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.chooseMenuItem('Add sheet');
    await app.chooseLayout('Single');
    await app.clickSheetButton('Sheet 1 of 2');
    await app.addPhotos(manyPhotos(5));
    const project = await app.project();
    expect(
      project.sheets.map((sheet) => [
        sheet.layoutId,
        sheet.cells.filter((cell) => cell.photoNumber !== null).length,
      ]),
    ).toEqual([
      ['g4', 4],
      ['g4', 1],
      ['one', 0],
    ]);
  });

  test('Samples empty the sheet first', async ({ openApp }) => {
    const app = await openApp();
    await app.addPhotos([LANDSCAPE, PORTRAIT]);
    await app.openTab('Photos');
    await app.button('Samples').click();
    await expect
      .poll(async () => (await fileNames(app)).length, { timeout: 30_000 })
      .toBe(6);
    await app.waitUntilIdle();
    const project = await app.project();
    expect(project.sheets).toHaveLength(1);
    expect(await isFilled(app)).toEqual([true, true, true, true]);
  });

  test('"Add photos" in the Photos tab starts a new sheet when this one is full', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos(FOUR_PHOTOS);
    await app.addPhotos([SQUARE]);
    expect((await app.project()).sheets).toHaveLength(2);
    expect((await app.cells()).length).toBe(4);
  });

  test('a new layout keeps the photos in order and closes the holes', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos([LANDSCAPE, PORTRAIT, SQUARE]);
    await app.clickCell(1);
    await chooseFit(app, 'Fit the whole photo');
    await app.finishCellEditing();
    await app.clickCell(0);
    await app.chooseMenuItem('Remove photo');
    await app.chooseLayout('Side by side');
    expect(await isFilled(app)).toEqual([true, true]);
    expect((await app.cells()).map((cell) => cell.fitMode)).toEqual([
      'fit',
      'fill',
    ]);
  });

  test('the layout list is not sorted again by the click that chooses one', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos(FOUR_PHOTOS);
    await app.waitForQuietPage();
    const places = async () => [
      (await app.button('Single').boundingBox())!.x,
      (await app.button('Grid of 4').boundingBox())!.x,
    ];
    await app.button('Single').scrollIntoViewIfNeeded();
    const [single, grid] = await places();
    await app.button('Single').click();
    const [singleAfter, gridAfter] = await places();
    expect(singleAfter - gridAfter).toBe(single - grid);
  });

  test('a removed photo leaves its fit behind, a file that cannot be opened does not', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos([LANDSCAPE]);
    await app.clickCell(0);
    await chooseFit(app, 'Fit the whole photo');
    await app.button('Rotate').click();
    await app.chooseMenuItem('Remove photo');
    expect(await app.cell(0)).toMatchObject({
      photoNumber: null,
      fitMode: 'fit',
      rotationDeg: 0,
    });
    await app.page
      .getByLabel('Add photos to cell 1', { exact: true })
      .setInputFiles([NOT_AN_IMAGE]);
    await expect(app.toast()).toHaveText("Couldn't open corrupt.jpg.");
    expect(await app.cell(0)).toMatchObject({
      photoNumber: null,
      fitMode: 'fill',
      rotationDeg: 0,
    });
  });
});
