import type { InlayApp } from '../harness/inlay-app.ts';
import {
  FOUR_PHOTOS,
  LANDSCAPE,
  NOT_AN_IMAGE,
  PORTRAIT,
  SQUARE,
} from '../harness/photos.ts';
import { expect, test } from '../harness/test.ts';

const photoNumbers = async (app: InlayApp) =>
  (await app.cells()).map((cell) => cell.photoNumber);

test.describe('adding and placing photos @cross-browser', () => {
  test('the empty sheet, an empty cell, and the Photos tab each add a photo', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.page
      .locator('input[aria-label="Add photos"]')
      .setInputFiles([LANDSCAPE]);
    await app.waitUntilIdle();
    expect(await photoNumbers(app)).toEqual([0, null, null, null]);

    await app.page.getByLabel('Add photos to cell 3').setInputFiles([PORTRAIT]);
    await app.waitUntilIdle();
    expect(await photoNumbers(app)).toEqual([0, null, 1, null]);

    await app.addPhotos([SQUARE]);
    expect(await photoNumbers(app)).toEqual([0, 1, 2, null]);
    expect(
      (await app.read('readPhotos')).map((photo) => [
        photo.fileName,
        photo.sizePhotoPx.width,
        photo.sizePhotoPx.height,
      ]),
    ).toEqual([
      ['landscape.png', 1500, 1000],
      ['portrait.png', 1000, 1500],
      ['square.png', 1200, 1200],
    ]);
  });

  test('a dropped file goes into the cell under the pointer', async ({
    openApp,
  }) => {
    const app = await openApp();
    const center = await app.cellCenter(3);
    const transfer = await app.page.evaluateHandle((base64) => {
      const bytes = Uint8Array.from(atob(base64), (character) =>
        character.charCodeAt(0),
      );
      const data = new DataTransfer();
      data.items.add(new File([bytes], 'dropped.png', { type: 'image/png' }));
      return data;
    }, SQUARE.buffer.toString('base64'));
    for (const type of ['dragover', 'drop'])
      await app.canvas().dispatchEvent(type, {
        dataTransfer: transfer,
        clientX: center.x,
        clientY: center.y,
      });
    await app.waitUntilIdle();
    expect(await photoNumbers(app)).toEqual([null, null, null, 0]);
  });

  test('more photos than cells make a new sheet', async ({ openApp }) => {
    const app = await openApp();
    await app.addPhotos([...FOUR_PHOTOS, SQUARE]);
    const project = await app.project();
    expect(
      project.sheets.map(
        (sheet) =>
          sheet.cells.filter((cell) => cell.photoNumber !== null).length,
      ),
    ).toEqual([4, 1]);
    await expect(app.toast()).toHaveText('Added 1 new sheet.');
    await expect(
      app.page.getByText('Sheet 1 of 2', { exact: true }),
    ).toBeVisible();
  });

  test('a file that is not an image is reported and leaves no photo', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos([NOT_AN_IMAGE]);
    await expect(app.toast()).toHaveText("Couldn't open corrupt.jpg.");
    expect(await photoNumbers(app)).toEqual([null, null, null, null]);
    expect(await app.read('readPhotos')).toEqual([]);
  });

  test('a JPEG is stored the way its EXIF orientation says', async ({
    openApp,
  }) => {
    const app = await openApp();
    const jpeg = Buffer.from(
      await app.page.evaluate(async () => {
        const canvas = new OffscreenCanvas(1500, 1000);
        const context = canvas.getContext('2d')!;
        context.fillStyle = '#c33';
        context.fillRect(0, 0, 750, 1000);
        const blob = await canvas.convertToBlob({ type: 'image/jpeg' });
        return [...new Uint8Array(await blob.arrayBuffer())];
      }),
    );
    // An APP1 segment with one EXIF tag: orientation 6, a quarter turn.
    const exif = Buffer.concat([
      Buffer.from('Exif\0\0'),
      Buffer.from(
        '4d4d002a00000008000101120003000000010006000000000000',
        'hex',
      ),
    ]);
    const segment = Buffer.concat([
      Buffer.from([0xff, 0xe1, 0, exif.length + 2]),
      exif,
    ]);
    const buffer = Buffer.concat([
      jpeg.subarray(0, 2),
      segment,
      jpeg.subarray(2),
    ]);
    await app.addPhotos([
      { name: 'turned.jpg', mimeType: 'image/jpeg', buffer },
    ]);
    expect(await app.read('readPhotos')).toEqual([
      { fileName: 'turned.jpg', sizePhotoPx: { width: 1000, height: 1500 } },
    ]);
  });

  test('Samples adds four drawn photos', async ({ openApp }) => {
    const app = await openApp();
    await app.openTab('Photos');
    await app.chooseTool('Samples');
    await expect.poll(() => photoNumbers(app)).toEqual([0, 1, 2, 3]);
    expect(
      (await app.read('readPhotos')).map((photo) => photo.fileName),
    ).toEqual(['Sample 1', 'Sample 2', 'Sample 3', 'Sample 4']);
  });

  test('Replace keeps turn and flip, Remove empties the cell, Undo brings it back', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos([LANDSCAPE]);
    await app.clickCell(0);
    await app.button('Flip horizontal').click();
    await app.button('Rotate').click();
    await app.button('More').click();
    await app.chooseFiles(
      app.page.getByRole('menuitem', { name: 'Replace photo' }),
      [SQUARE],
    );
    await app.waitUntilIdle();
    expect(await app.cell(0)).toMatchObject({
      rotationDeg: 270,
      isFlippedHorizontally: true,
      zoomRatio: 1,
    });
    expect(
      (await app.read('readPhotos')).map((photo) => photo.fileName),
    ).toContain('square.png');

    await app.clickCell(0);
    await app.chooseMenuItem('Remove photo');
    expect((await app.cell(0)).photoNumber).toBeNull();
    await app.button('Undo').click();
    expect((await app.cell(0)).photoNumber).toBe(0);
  });

  test('a library thumbnail fills the first empty cell', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos([LANDSCAPE, PORTRAIT]);
    await app.openTab('Photos');
    await app.button('Place portrait.png').click();
    expect(await photoNumbers(app)).toEqual([0, 1, 1, null]);
  });
});
