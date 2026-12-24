import {
  frameWithSpacingAndCorners,
  typeMillimetres,
  zoomCell,
} from '../harness/flows.ts';
import type { InlayApp } from '../harness/inlay-app.ts';
import { FOUR_PHOTOS, LANDSCAPE, PORTRAIT } from '../harness/photos.ts';
import { expect, test } from '../harness/test.ts';

// In the 4×6 grid of 4, a cell is a little taller than a 2:3 photo, so the two limits differ at 150 %.
const MAX_OFFSET_X = expect.closeTo(0.273224, 6) as unknown as number;
const MIN_OFFSET_X = expect.closeTo(-0.273224, 6) as unknown as number;

const offsets = async (app: InlayApp, index = 0) => {
  const cell = await app.cell(index);
  return [cell.offsetXCellFraction, cell.offsetYCellFraction];
};

/** A wide photo in a tall cell, pushed to the left edge. */
async function pushToLeftEdge(app: InlayApp) {
  await app.addPhotos([LANDSCAPE]);
  await app.clickCell(0);
  await app.chooseTool('Align');
  await app.button('Left').click();
  await app.settleEdit();
  await app.finishCellEditing();
  return (await offsets(app))[0];
}

test.describe('editing one cell @cross-browser', () => {
  test('a click selects a photo; Done and Escape let go', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos(FOUR_PHOTOS);
    await app.clickCell(1);
    expect(await app.read('readSelectedCellIndex')).toBe(1);
    await expect(app.page.getByText('Photo', { exact: true })).toBeVisible();
    await app.finishCellEditing();
    expect(await app.read('readSelectedCellIndex')).toBeNull();
    await app.clickCell(2);
    await app.page.keyboard.press('Escape');
    expect(await app.read('readSelectedCellIndex')).toBeNull();
  });

  test('the zoom slider zooms, and Undo restores', async ({ openApp }) => {
    const app = await openApp();
    await app.addPhotos(FOUR_PHOTOS);
    await zoomCell(app, 1);
    expect((await app.cell(1)).zoomRatio).toBe(1.5);
    await expect(app.button('Zoom')).toContainText('150%');
    await app.finishCellEditing();
    await app.button('Undo').click();
    expect((await app.cell(1)).zoomRatio).toBe(1);
  });

  test('the wheel zooms the selected photo and stops the page from scrolling', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos(FOUR_PHOTOS);
    await app.page.evaluate(() => {
      const seen: boolean[] = [];
      Object.assign(window, { wheelPrevented: seen });
      addEventListener('wheel', (event) => seen.push(event.defaultPrevented));
    });
    const prevented = () =>
      app.page.evaluate(
        () =>
          (window as unknown as { wheelPrevented: boolean[] }).wheelPrevented,
      );

    const center = await app.cellCenter(0);
    await app.page.mouse.move(center.x, center.y);
    await app.page.mouse.wheel(0, -200);
    await expect.poll(prevented).toEqual([false]);
    expect((await app.cell(0)).zoomRatio).toBe(1);

    await app.clickCell(0);
    await app.page.mouse.wheel(0, -200);
    await expect.poll(prevented).toEqual([false, true]);
    await app.settleEdit();
    expect((await app.cell(0)).zoomRatio).toBeCloseTo(Math.exp(0.3), 6);
    await app.finishCellEditing();
    await app.button('Undo').click();
    expect((await app.cell(0)).zoomRatio).toBe(1);
  });

  test('a drag moves the photo and stops at its edge', async ({ openApp }) => {
    const app = await openApp();
    await app.addPhotos(FOUR_PHOTOS);
    await zoomCell(app, 1);
    const box = await app.cellBox(1);
    // 20 px is away from every snap point of this cell.
    await app.dragCell(1, 20, 20);
    const [x, y] = await offsets(app, 1);
    expect(x).toBeCloseTo(20 / box.width, 3);
    expect(y).toBeCloseTo(20 / box.height, 3);
    await app.dragCell(1, box.width, box.height);
    expect(await offsets(app, 1)).toEqual([
      MAX_OFFSET_X,
      expect.closeTo(0.25, 6),
    ]);
  });

  test('a drag snaps to the center within 6 screen pixels, with guides', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos(FOUR_PHOTOS);
    await zoomCell(app, 1);
    const center = await app.cellCenter(1);
    await app.dragCell(1, 30, 30, { release: false });
    await app.page.mouse.move(center.x + 5, center.y + 5, { steps: 4 });
    expect(await app.read('readSnapGuideCount')).toBe(2);
    expect(await offsets(app, 1)).toEqual([0, 0]);

    await app.page.mouse.move(center.x + 7, center.y + 7, { steps: 2 });
    expect(await app.read('readSnapGuideCount')).toBe(0);
    expect((await offsets(app, 1))[0]).toBeGreaterThan(0);
    await app.page.mouse.up();
  });

  test('Center, the nine alignments, and the two center lines', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos(FOUR_PHOTOS);
    await zoomCell(app, 1);
    await app.chooseTool('Align');
    const expected: [string, unknown, number][] = [
      ['Top left', MAX_OFFSET_X, 0.25],
      ['Top', 0, 0.25],
      ['Top right', MIN_OFFSET_X, 0.25],
      ['Left', MAX_OFFSET_X, 0],
      ['Right', MIN_OFFSET_X, 0],
      ['Bottom left', MAX_OFFSET_X, -0.25],
      ['Bottom', 0, -0.25],
      ['Bottom right', MIN_OFFSET_X, -0.25],
    ];
    for (const [name, x, y] of expected) {
      await app.button(name).click();
      expect(await offsets(app, 1), name).toEqual([x, expect.closeTo(y, 6)]);
    }
    await app.button('Center horizontally').click();
    expect(await offsets(app, 1)).toEqual([0, expect.closeTo(-0.25, 6)]);
    await app.button('Center vertically').click();
    expect(await offsets(app, 1)).toEqual([0, 0]);
    // Two buttons are named Center: the tool key comes first, the middle alignment second.
    const center = app.button('Center');
    await app.button('Top left').click();
    await center.last().click();
    expect(await offsets(app, 1)).toEqual([0, 0]);
    await app.button('Top left').click();
    await center.first().click();
    expect(await offsets(app, 1)).toEqual([0, 0]);
  });

  test('Fit and Fill, the F key, and Apply to all with its Undo', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos(FOUR_PHOTOS);
    await app.clickCell(0);
    await app.chooseFitTool();
    await app.button('Fit the whole photo').click();
    expect((await app.cell(0)).fitMode).toBe('fit');
    await app.page.keyboard.press('f');
    expect((await app.cell(0)).fitMode).toBe('fill');
    await app.page.keyboard.press('f');
    await app.button('Apply Fit to all photos').click();
    expect((await app.cells()).map((cell) => cell.fitMode)).toEqual([
      'fit',
      'fit',
      'fit',
      'fit',
    ]);
    await expect(app.toast()).toContainText('3 photos set to Fit');
    await app.button('Undo', app.toast()).click();
    expect((await app.cells()).map((cell) => cell.fitMode)).toEqual([
      'fit',
      'fill',
      'fill',
      'fill',
    ]);
  });

  test('flip both ways and turn a quarter', async ({ openApp }) => {
    const app = await openApp();
    await app.addPhotos(FOUR_PHOTOS);
    const before = await app.exportImage();
    await app.clickCell(0);
    await app.button('Flip horizontal').click();
    await app.button('Rotate').click();
    await app.chooseMenuItem('Flip vertical');
    expect(await app.cell(0)).toMatchObject({
      isFlippedHorizontally: true,
      isFlippedVertically: true,
      rotationDeg: 270,
    });
    await app.finishCellEditing();
    expect((await app.exportImage()).equals(before)).toBe(false);
  });

  test('Swap exchanges two photos, and Undo puts them back', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos(FOUR_PHOTOS);
    const before = await app.exportImage();
    await app.clickCell(0);
    await app.chooseTool('Swap');
    await app.clickCell(1);
    expect(await app.read('readSelectedCellIndex')).toBe(1);
    await app.finishCellEditing();
    expect((await app.exportImage()).equals(before)).toBe(false);
    await app.button('Undo').click();
    expect((await app.exportImage()).equals(before)).toBe(true);
  });

  // The old app moves a photo back inside its cell while it draws, and keeps that new place.
  for (const change of ['margin', 'layout', 'paper'] as const)
    test(`a photo at the edge stays clamped after ${change} changes and changes back`, async ({
      openApp,
    }) => {
      const app = await openApp();
      const atEdge = await pushToLeftEdge(app);
      const offsetX = async () => (await offsets(app))[0];
      if (change === 'margin') {
        await app.openTab('Frame');
        await app.chooseTool('Margin');
        await app.button('Top and bottom').click();
        await typeMillimetres(app, '15');
      } else if (change === 'layout') await app.chooseLayout('Stacked');
      else await app.choosePaper('6×6 in');
      await expect.poll(offsetX).toBeLessThan(atEdge - 0.01);
      const clamped = await offsetX();

      if (change === 'margin') await typeMillimetres(app, '4');
      else if (change === 'layout') await app.chooseLayout('Grid of 4');
      else await app.choosePaper('4×6 in');
      await app.exportImage();
      expect(await offsetX()).toBe(clamped);
    });
});

test('two fingers zoom the selected photo', async ({
  openApp,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium',
    'Only Chromium can send real touch points to a page.',
  );
  const app = await openApp('candidate', {
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  await app.addPhotos([PORTRAIT]);
  await app.clickCell(0);
  const { x, y } = await app.cellCenter(0);
  const session = await app.page.context().newCDPSession(app.page);
  const touch = (
    type: 'touchStart' | 'touchMove' | 'touchEnd',
    halfDistance?: number,
  ) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints:
        halfDistance === undefined
          ? []
          : [
              { x: x - halfDistance, y, id: 1 },
              { x: x + halfDistance, y, id: 2 },
            ],
    });
  await touch('touchStart', 20);
  for (let halfDistance = 22; halfDistance <= 44; halfDistance += 2)
    await touch('touchMove', halfDistance);
  await touch('touchEnd');
  await expect
    .poll(async () => (await app.cell(0)).zoomRatio)
    .toBeCloseTo(2.2, 2);
  await app.finishCellEditing();
  await app.button('Undo').click();
  expect((await app.cell(0)).zoomRatio).toBe(1);
});

test('spacing and corners reach the export', async ({ openApp }) => {
  const app = await openApp();
  await app.addPhotos(FOUR_PHOTOS);
  const before = await app.exportImage();
  await frameWithSpacingAndCorners(app);
  expect((await app.exportImage()).equals(before)).toBe(false);
});
