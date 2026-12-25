import { expectSamePixels } from '../harness/images.ts';
import {
  dragRuler,
  expectOneUndoStep,
  MM_PER_PERCENT_4X6,
  pass,
  passCommitDelay,
  pauseClock,
  rulerPoint,
  undo,
  withClock,
} from '../harness/hands.ts';
import type { InlayApp } from '../harness/inlay-app.ts';
import { FOUR_PHOTOS } from '../harness/photos.ts';
import { expect, test, type OpenOptions } from '../harness/test.ts';

const marginMm = async (app: InlayApp) =>
  (await app.project()).sheetStyle.marginPercent.top * MM_PER_PERCENT_4X6;
const contrast = async (app: InlayApp) =>
  (await app.project()).adjustments.contrast;
const zoomPercent = async (app: InlayApp) =>
  Math.round((await app.cell(0)).zoomRatio * 100);

/** The Margin ruler, after one other edit, so that an undo step too few shows. */
async function marginRuler(app: InlayApp) {
  await app.openTab('Frame');
  await app.chooseTool('Background');
  await app.button('Cream').click();
  await app.chooseTool('Margin');
  await pauseClock(app);
}

async function openMargin(
  openApp: (role: 'candidate', options: OpenOptions) => Promise<InlayApp>,
) {
  const app = await openApp('candidate', withClock());
  await marginRuler(app);
  return app;
}

async function zoomRuler(app: InlayApp) {
  await app.addPhotos(FOUR_PHOTOS);
  await app.clickCell(0);
  await app.chooseTool('Zoom');
  await pauseClock(app);
}

test.describe('the ruler', () => {
  test('a drag to the left raises the value, as one step', async ({
    openApp,
  }) => {
    const app = await openMargin(openApp);
    const before = await marginMm(app);
    await expectOneUndoStep(app, () => dragRuler(app, -60));
    expect(await marginMm(app)).toBeGreaterThan(before + 1);
    await pass(app, 500);
    const raised = await marginMm(app);
    await dragRuler(app, 30);
    expect(await marginMm(app)).toBeLessThan(raised);
  });

  test('a drag goes on when the pointer leaves the ruler', async ({
    openApp,
  }) => {
    const app = await openMargin(openApp);
    const { x, y } = await rulerPoint(app);
    await app.page.mouse.move(x, y);
    await app.page.mouse.down();
    await app.page.mouse.move(x - 20, y, { steps: 2 });
    const atRuler = await marginMm(app);
    await app.page.mouse.move(x - 80, y - 200, { steps: 4 });
    expect(await marginMm(app)).toBeGreaterThan(atRuler + 1);
    await app.page.mouse.up();
  });

  test('a quick release slides on, and the whole motion is one step', async ({
    openApp,
  }) => {
    const app = await openMargin(openApp);
    let atRelease = 0;
    await expectOneUndoStep(app, async () => {
      const { x, y } = await rulerPoint(app);
      await app.page.mouse.move(x, y);
      await app.page.mouse.down();
      for (let step = 1; step <= 6; step++) {
        await pass(app, 16);
        await app.page.mouse.move(x - 12 * step, y);
      }
      atRelease = await marginMm(app);
      await app.page.mouse.up();
      await pass(app, 3_000);
    });
    expect(await marginMm(app)).toBeGreaterThan(atRelease + 1);
  });

  test('plus and minus go to the next round value in millimetres', async ({
    openApp,
  }) => {
    const app = await openMargin(openApp);
    const press = async (name: string) => {
      await app.button(name).click();
      await passCommitDelay(app);
      return marginMm(app);
    };
    // The default of 3.5 percent is 3.56 mm.
    expect(await press('Increase')).toBeCloseTo(4, 1);
    expect(await press('Decrease')).toBeCloseTo(3.5, 1);
    expect(await press('Decrease')).toBeCloseTo(3, 1);
  });

  test('a hold repeats after 400 ms, each 70 ms, as one step', async ({
    openApp,
  }) => {
    const app = await openMargin(openApp);
    await expectOneUndoStep(app, async () => {
      await app.button('Increase').hover();
      await app.page.mouse.down();
      expect(await marginMm(app)).toBeCloseTo(4, 1);
      await pass(app, 460);
      expect(await marginMm(app)).toBeCloseTo(4, 1);
      await pass(app, 20);
      expect(await marginMm(app)).toBeCloseTo(4.5, 1);
      await pass(app, 140);
      expect(await marginMm(app)).toBeCloseTo(5.5, 1);
      await app.page.mouse.up();
      await passCommitDelay(app);
      expect(await marginMm(app)).toBeCloseTo(5.5, 1);
    });
  });

  test('arrow keys within 400 ms of each other are one step', async ({
    openApp,
  }) => {
    const app = await openMargin(openApp);
    // Undo builds the ruler again, so each key goes to the slider by role.
    const arrow = () => app.slider().press('ArrowRight');
    await expectOneUndoStep(app, async () => {
      await arrow();
      await pass(app, 390);
      await arrow();
      await passCommitDelay(app);
    });
    await arrow();
    await pass(app, 410);
    await expectOneUndoStep(app, async () => {
      await arrow();
      await passCommitDelay(app);
    });
  });

  test('the wheel moves the ruler, keeps the page still, and two turns are one step', async ({
    openApp,
  }) => {
    const app = await openMargin(openApp);
    const before = await marginMm(app);
    await app.page.evaluate(() =>
      addEventListener('wheel', (event) =>
        Object.assign(window, { wheelKept: event.defaultPrevented }),
      ),
    );
    await app.slider().hover({ position: { x: 40, y: 30 } });
    await expectOneUndoStep(app, async () => {
      await app.page.mouse.wheel(0, 30);
      await expect.poll(() => marginMm(app)).toBeGreaterThan(before);
      const first = await marginMm(app);
      await pass(app, 290);
      await app.page.mouse.wheel(0, 30);
      await expect.poll(() => marginMm(app)).toBeGreaterThan(first);
      await passCommitDelay(app);
    });
    expect(
      await app.page.evaluate(
        () => (window as unknown as { wheelKept: boolean }).wheelKept,
      ),
    ).toBe(true);
  });

  test('a double tap goes back to the default', async ({ openApp }) => {
    const app = await openMargin(openApp);
    await app.button('Increase').click();
    await app.button('Increase').click();
    await passCommitDelay(app);
    const { x, y } = await rulerPoint(app);
    await app.page.mouse.click(x, y);
    await pass(app, 320);
    await app.page.mouse.click(x, y);
    expect(await marginMm(app), 'two slow taps').toBeCloseTo(4.5, 1);
    await pass(app, 500);
    await expectOneUndoStep(app, async () => {
      await app.page.mouse.click(x, y);
      await pass(app, 280);
      await app.page.mouse.click(x, y);
      await passCommitDelay(app);
    });
    // The default of 3.5 percent is rounded to the ruler's step of 0.1 mm.
    expect(await marginMm(app)).toBeCloseTo(3.6, 3);
  });

  test('it holds at 0: a short drag and one arrow stay, Shift and plus leave', async ({
    openApp,
  }) => {
    const app = await openApp('candidate', withClock());
    await app.openTab('Adjust');
    await app.chooseTool('Contrast');
    await pauseClock(app);
    await dragRuler(app, -6);
    expect(await contrast(app)).toBe(0);
    await app.slider().press('ArrowRight');
    await passCommitDelay(app);
    expect(await contrast(app), 'one arrow key').toBe(0);
    await app.slider().press('Shift+ArrowRight');
    await passCommitDelay(app);
    expect(await contrast(app), 'Shift and an arrow key').toBe(10);
    await undo(app);
    await app.button('Increase').click();
    await passCommitDelay(app);
    expect(await contrast(app), 'the plus button').toBe(1);
  });

  test('Zoom holds at 100 percent, and snaps exact values near 100 and 200', async ({
    openApp,
  }) => {
    const app = await openApp('candidate', withClock());
    await zoomRuler(app);
    await app.slider().press('ArrowRight');
    await passCommitDelay(app);
    expect(await zoomPercent(app), 'one arrow key').toBe(100);
    for (const [typed, shown] of [
      ['103', 100],
      ['113', 113],
      ['196', 200],
      ['205', 200],
      ['207', 207],
    ] as const) {
      await app.button('Type a value').click();
      await app.page.keyboard.type(typed);
      await app.page.keyboard.press('Enter');
      await passCommitDelay(app);
      expect(await zoomPercent(app), typed).toBe(shown);
    }
    await app.button('Increase').click();
    await passCommitDelay(app);
    expect(await zoomPercent(app)).toBe(210);
  });

  test('the marks follow a change to dark mode', async ({
    openApp,
  }, testInfo) => {
    const marks = async (app: InlayApp) => {
      await app.openTab('Frame');
      await app.chooseTool('Spacing');
      return app.slider().screenshot({ animations: 'disabled' });
    };
    const reference = await openApp('reference', { colorScheme: 'dark' });
    const app = await openApp();
    await app.openTab('Frame');
    await app.chooseTool('Spacing');
    await app.page.emulateMedia({ colorScheme: 'dark' });
    await expect
      .poll(() =>
        app.page.evaluate(
          () => matchMedia('(prefers-color-scheme: dark)').matches,
        ),
      )
      .toBe(true);
    const expected = await marks(reference);
    await expectSamePixels(
      testInfo,
      'ruler-after-dark-change',
      expected,
      await app.slider().screenshot({ animations: 'disabled' }),
    );
  });
});
