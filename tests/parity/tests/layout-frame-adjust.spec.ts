import {
  ADJUSTMENT_NAMES,
  LAYOUT_CELL_COUNTS,
  PAPERS,
  setAllAdjustments,
  typeMillimetres,
} from '../harness/flows.ts';
import type { InlayApp } from '../harness/inlay-app.ts';
import { FOUR_PHOTOS } from '../harness/photos.ts';
import { expect, test } from '../harness/test.ts';

const margins = async (app: InlayApp) =>
  (await app.project()).sheetStyle.marginPercent;

test.describe('layout, paper, frame, and adjust @cross-browser', () => {
  test('each of the 15 layouts has its cells, and Undo restores the last one', async ({
    openApp,
  }) => {
    const app = await openApp();
    for (const [name, cellCount] of [...LAYOUT_CELL_COUNTS].reverse()) {
      await app.chooseLayout(name);
      expect((await app.cells()).length, name).toBe(cellCount);
      await expect(app.button(name)).toHaveAttribute('aria-pressed', 'true');
    }
    await app.button('Undo').click();
    expect((await app.cells()).length).toBe(12);
  });

  test('each paper size has its shape, both ways, and 1:1 has no landscape', async ({
    openApp,
  }) => {
    const app = await openApp();
    for (const paper of PAPERS) {
      await app.choosePaper(paper.name);
      for (const landscape of paper.widthMm === paper.heightMm
        ? [false]
        : [true, false]) {
        if (paper.widthMm !== paper.heightMm)
          await app.button(landscape ? 'Landscape' : 'Portrait').click();
        const ratio = landscape
          ? paper.widthMm / paper.heightMm
          : paper.heightMm / paper.widthMm;
        await expect
          .poll(
            async () => {
              const size = await app.canvasSizeCssPx();
              return Math.abs(size.height / size.width - ratio);
            },
            { message: `${paper.name} landscape=${landscape}` },
          )
          .toBeLessThan(0.005);
      }
    }
    await app.choosePaper('6×6 in');
    await expect(app.button('Landscape')).toBeDisabled();
  });

  test('margin moves all sides, a pair, or one side', async ({ openApp }) => {
    const app = await openApp();
    await app.openTab('Frame');
    await app.chooseTool('Margin');
    await app.pressOnSlider('ArrowRight', 5);
    await expect(app.button('Margin')).toContainText('4.1 mm');
    const all = await margins(app);
    expect([all.right, all.bottom, all.left]).toEqual([
      all.top,
      all.top,
      all.top,
    ]);

    await app.button('Left and right').click();
    await app.pressOnSlider('ArrowRight', 5);
    const pair = await margins(app);
    expect(pair.left).toBe(pair.right);
    expect(pair.left).toBeGreaterThan(all.left);
    expect([pair.top, pair.bottom]).toEqual([all.top, all.bottom]);

    await app.button('Top').click();
    await app.pressOnSlider('ArrowLeft', 5);
    const one = await margins(app);
    expect(one.top).toBeLessThan(pair.top);
    expect([one.right, one.bottom, one.left]).toEqual([
      pair.right,
      pair.bottom,
      pair.left,
    ]);
    await expect(app.button('Margin')).toContainText('Mixed');
  });

  test('the step buttons, the keypad, spacing, and corners on 4×6', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.openTab('Frame');
    await app.chooseTool('Margin');
    await app.button('Increase').click();
    await expect(app.button('Margin')).toContainText('4.0 mm');
    await app.button('Decrease').click();
    await expect(app.button('Margin')).toContainText('3.5 mm');
    await typeMillimetres(app, '5');
    await expect(app.button('Margin')).toContainText('5.0 mm');
    await app.button('Undo').click();
    await expect(app.button('Margin')).toContainText('3.5 mm');

    await app.chooseTool('Spacing');
    await app.pressOnSlider('ArrowRight', 5);
    await expect(app.button('Spacing')).toContainText('2.0 mm');
    await app.chooseTool('Corners');
    await app.pressOnSlider('ArrowRight', 10);
    await expect(app.button('Corners')).toContainText('1.0 mm');
  });

  test('background swatches and a custom color', async ({ openApp }) => {
    const app = await openApp();
    await app.openTab('Frame');
    await app.chooseTool('Background');
    await app.button('Black').click();
    expect((await app.project()).sheetStyle.backgroundColor).toBe('#1b1b1e');
    await app.page.locator('input[type=color]').fill('#336699');
    expect((await app.project()).sheetStyle.backgroundColor).toBe('#336699');
    await expect(app.button('Background')).toContainText('#336699');
    await app.button('Undo').click();
    expect((await app.project()).sheetStyle.backgroundColor).toBe('#1b1b1e');
  });

  test('six adjustments change the values, and Reset all clears them', async ({
    openApp,
  }) => {
    const app = await openApp();
    await setAllAdjustments(app);
    expect((await app.project()).adjustments).toEqual({
      contrast: 20,
      brightness: -20,
      blackPoint: 20,
      saturation: -20,
      warmth: 20,
      tint: -20,
    });
    for (const name of ADJUSTMENT_NAMES)
      await expect(app.button(name)).toContainText(/[+-]20/);
    await app.button('Reset all').click();
    expect(Object.values((await app.project()).adjustments)).toEqual([
      0, 0, 0, 0, 0, 0,
    ]);
  });

  test('holding for the original, with the button or the backslash key', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos(FOUR_PHOTOS);
    const original = await app.previewPixels();
    await app.openTab('Adjust');
    await app.chooseTool('Brightness');
    await app.pressOnSlider('Shift+ArrowRight', 4);
    await expect.poll(() => app.previewPixels()).not.toBe(original);
    const adjusted = await app.previewPixels();

    await app.button('Hold to see the original').hover();
    await app.page.mouse.down();
    await expect.poll(() => app.previewPixels()).toBe(original);
    await app.page.mouse.up();
    await expect.poll(() => app.previewPixels()).toBe(adjusted);

    await app.slider().evaluate((element) => (element as HTMLElement).blur());
    await app.page.keyboard.down('\\');
    await expect.poll(() => app.previewPixels()).toBe(original);
    await app.page.keyboard.up('\\');
    await expect.poll(() => app.previewPixels()).toBe(adjusted);
  });
});
