import {
  expectOneUndoStep,
  MM_PER_PERCENT_4X6,
  pass,
  passCommitDelay,
  pauseClock,
  withClock,
} from '../harness/hands.ts';
import type { InlayApp } from '../harness/inlay-app.ts';
import { FOUR_PHOTOS } from '../harness/photos.ts';
import { expect, PHONE, test, type OpenOptions } from '../harness/test.ts';

const marginMm = async (app: InlayApp) =>
  (await app.project()).sheetStyle.marginPercent.top * MM_PER_PERCENT_4X6;

const pad = (app: InlayApp) => app.dialog('Type Margin, all sides');
const padKey = (app: InlayApp, name: string) => app.button(name, pad(app));
const valueLabel = (app: InlayApp) => app.button('Type a value');

/** The Margin ruler on a phone, after one other edit. */
async function openMargin(
  openApp: (role: 'candidate', options: OpenOptions) => Promise<InlayApp>,
) {
  const app = await openApp('candidate', withClock({ viewport: PHONE }));
  await app.openTab('Frame');
  await app.chooseTool('Background');
  await app.button('Cream').click();
  await app.chooseTool('Margin');
  await pauseClock(app);
  return app;
}

test.describe('the number pad', () => {
  test('its keys type a value, Delete and point included, and Done keeps it as one step', async ({
    openApp,
  }) => {
    const app = await openMargin(openApp);
    await expectOneUndoStep(app, async () => {
      await valueLabel(app).click();
      for (const name of ['7', '.', '5']) await padKey(app, name).click();
      expect(await marginMm(app), 'shown at once').toBeCloseTo(7.5, 1);
      await padKey(app, 'Delete').click();
      await padKey(app, '2').click();
      expect(await marginMm(app)).toBeCloseTo(7.2, 1);
      await padKey(app, 'Done').click();
      await passCommitDelay(app);
      await expect(pad(app)).toBeHidden();
    });
    expect(await marginMm(app)).toBeCloseTo(7.2, 1);
  });

  test('every digit key types its digit', async ({ openApp }) => {
    const app = await openMargin(openApp);
    await valueLabel(app).click();
    for (const digit of ['1', '2', '3', '4', '5', '6', '7', '8', '9']) {
      await padKey(app, digit).click();
      await expect(pad(app).getByRole('status')).toContainText(digit);
      await padKey(app, 'Delete').click();
    }
    await padKey(app, '1').click();
    await padKey(app, '0').click();
    expect(await marginMm(app)).toBeCloseTo(10, 1);
  });

  test('a typed value stays inside the range while the pad is open', async ({
    openApp,
  }) => {
    const app = await openMargin(openApp);
    await valueLabel(app).click();
    await app.page.keyboard.type('99');
    await expect(pad(app)).toBeVisible();
    expect((await app.project()).sheetStyle.marginPercent.top).toBeCloseTo(
      15,
      1,
    );
  });

  test('Escape brings the old value back and adds no step', async ({
    openApp,
  }) => {
    const app = await openMargin(openApp);
    const before = await app.project();
    await valueLabel(app).click();
    await app.page.keyboard.type('9');
    expect(await marginMm(app)).toBeCloseTo(9, 1);
    await app.page.keyboard.press('Escape');
    await passCommitDelay(app);
    await expect(pad(app)).toBeHidden();
    expect(await app.project()).toEqual(before);
    await app.page.keyboard.press('Control+z');
    expect((await app.project()).sheetStyle.backgroundColor).toBe('#ffffff');
  });

  test('it takes the keys before the sheet does, and gives the focus back', async ({
    openApp,
  }) => {
    const app = await openApp('candidate', withClock());
    await app.addPhotos(FOUR_PHOTOS);
    await app.clickCell(0);
    await app.chooseTool('Zoom');
    await pauseClock(app);
    await valueLabel(app).click();
    await app.page.keyboard.press('Escape');
    expect(await app.read('readSelectedCellIndex')).toBe(0);
    await pass(app, 300);
    await expect(valueLabel(app)).toBeFocused();
    await valueLabel(app).press('Enter');
    await app.page.keyboard.type('150');
    await app.page.keyboard.press('Enter');
    await pass(app, 300);
    expect((await app.cell(0)).zoomRatio).toBe(1.5);
    await expect(valueLabel(app)).toBeFocused();
  });

  test('a tap outside closes it, keeps the value, and does nothing else', async ({
    openApp,
  }) => {
    const app = await openMargin(openApp);
    await valueLabel(app).click();
    await app.page.keyboard.type('5');
    await pass(app, 50);
    // Real mouse input, because a locator click would wait for the key to be free.
    const menuKey = await app.button('More').boundingBox();
    await app.page.mouse.click(menuKey!.x + 10, menuKey!.y + 10);
    await passCommitDelay(app);
    await expect(pad(app)).toBeHidden();
    await expect(app.page.getByRole('menu')).toBeHidden();
    expect(await marginMm(app)).toBeCloseTo(5, 1);
    // With nothing typed, the top bar is not built again, so only the block stops this tap.
    await pass(app, 800);
    await valueLabel(app).click();
    await pass(app, 50);
    await app.page.mouse.click(menuKey!.x + 10, menuKey!.y + 10);
    await pass(app, 50);
    await expect(pad(app)).toBeHidden();
    await expect(app.page.getByRole('menu')).toBeHidden();
    // The block on the next tap lasts 700 ms at most.
    await pass(app, 800);
    await app.button('More').click();
    await expect(app.page.getByRole('menu')).toBeVisible();
  });
});
