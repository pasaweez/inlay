import {
  expectOneUndoStep,
  fileDialogs,
  nextFrames,
  pass,
  passCommitDelay,
  pauseClock,
  slowAnimations,
  touchScreen,
  undo,
  withClock,
} from '../harness/hands.ts';
import { zoomCell } from '../harness/flows.ts';
import type { InlayApp } from '../harness/inlay-app.ts';
import { FOUR_PHOTOS, LANDSCAPE, PORTRAIT } from '../harness/photos.ts';
import { expect, PHONE, test, type OpenOptions } from '../harness/test.ts';

const offsetX = async (app: InlayApp, index = 0) =>
  (await app.cell(index)).offsetXCellFraction;
const zoom = async (app: InlayApp, index = 0) =>
  (await app.cell(index)).zoomRatio;

const pixelRatio = (ratio: number) => ({
  prepare: (page: Parameters<NonNullable<OpenOptions['prepare']>>[0]) =>
    page.addInitScript((value) => {
      Object.defineProperty(window, 'devicePixelRatio', { value });
    }, ratio),
});

/** Four photos, the first selected and zoomed to 150 %. */
async function zoomedFirstCell(app: InlayApp) {
  await app.addPhotos(FOUR_PHOTOS);
  await zoomCell(app, 0);
}

async function pressCell(app: InlayApp, index: number) {
  const center = await app.cellCenter(index);
  await app.page.mouse.move(center.x, center.y);
  await app.page.mouse.down();
  return center;
}

test.describe('wheel', () => {
  async function selected(app: InlayApp) {
    await app.addPhotos(FOUR_PHOTOS);
    await app.clickCell(0);
    await pauseClock(app);
    const center = await app.cellCenter(0);
    await app.page.mouse.move(center.x, center.y);
  }
  const turn = async (app: InlayApp, deltaY: number) => {
    const before = await zoom(app);
    await app.page.mouse.wheel(0, deltaY);
    await expect.poll(() => zoom(app)).not.toBe(before);
  };

  test('turns less than 300 ms apart are one step', async ({ openApp }) => {
    const app = await openApp('candidate', withClock());
    await selected(app);
    await turn(app, -100);
    await passCommitDelay(app);
    await expectOneUndoStep(app, async () => {
      await turn(app, -100);
      await pass(app, 290);
      await turn(app, -100);
      await passCommitDelay(app);
    });
    await turn(app, -100);
    await pass(app, 310);
    await expectOneUndoStep(app, async () => {
      await turn(app, -100);
      await passCommitDelay(app);
    });
  });

  test('small turns add up through the snap at 100 %', async ({ openApp }) => {
    const app = await openApp('candidate', withClock());
    await selected(app);
    for (let turns = 0; turns < 3; turns++) await app.page.mouse.wheel(0, -20);
    await expect.poll(() => zoom(app)).toBeCloseTo(Math.exp(0.09), 6);
  });

  test('zoom snaps to 100 % and to 200 %', async ({ openApp }) => {
    const app = await openApp('candidate', withClock());
    await selected(app);
    // exp(0.675) is 1.96.
    await turn(app, -450);
    expect(await zoom(app)).toBe(2);
    // The raw value, not the snapped one, goes on.
    await turn(app, -100);
    expect(await zoom(app)).toBeCloseTo(Math.exp(0.825), 6);
    await turn(app, 520);
    expect(await zoom(app), '104.6 % is too far to snap').toBeCloseTo(
      Math.exp(0.045),
      6,
    );
    await app.page.mouse.wheel(0, 5);
    await expect.poll(() => zoom(app)).toBe(1);
  });

  test('it zooms the selected photo from anywhere on the sheet', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos(FOUR_PHOTOS);
    await app.clickCell(0);
    const other = await app.cellCenter(3);
    await app.page.mouse.move(other.x, other.y);
    await app.page.mouse.wheel(0, -200);
    await expect.poll(() => zoom(app, 0)).toBeCloseTo(Math.exp(0.3), 6);
    expect(await zoom(app, 3)).toBe(1);
  });
});

test.describe('drag', () => {
  test('the press selects a photo, and the same press drags it', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos([LANDSCAPE]);
    const center = await pressCell(app, 0);
    expect(await app.read('readSelectedCellIndex')).toBe(0);
    await app.page.mouse.move(center.x + 30, center.y, { steps: 4 });
    expect(await offsetX(app)).toBeGreaterThan(0);
    await app.page.mouse.up();
  });

  test('it starts after 6 canvas pixels, which are 3 screen pixels on a sharp screen', async ({
    openApp,
  }) => {
    const app = await openApp('candidate', pixelRatio(2));
    await zoomedFirstCell(app);
    const box = await app.cellBox(0);
    // 60 px is away from every snap point.
    await app.dragCell(0, 60, 0);
    const from = await offsetX(app);
    const center = await pressCell(app, 0);
    await app.page.mouse.move(center.x + 2, center.y);
    expect(await offsetX(app)).toBe(from);
    await app.page.mouse.move(center.x + 4, center.y);
    expect(await offsetX(app)).toBeCloseTo(from + 4 / box.width, 3);
    await app.page.mouse.up();
  });

  test('Alt turns the snap off while it is held', async ({ openApp }) => {
    const app = await openApp();
    await zoomedFirstCell(app);
    const box = await app.cellBox(0);
    const center = await pressCell(app, 0);
    await app.page.mouse.move(center.x + 30, center.y, { steps: 4 });
    await app.page.keyboard.down('Alt');
    await app.page.mouse.move(center.x + 3, center.y, { steps: 4 });
    expect(await offsetX(app)).toBeCloseTo(3 / box.width, 3);
    await app.page.keyboard.up('Alt');
    await app.page.mouse.move(center.x + 4, center.y);
    expect(await offsetX(app)).toBe(0);
    await app.page.mouse.up();
  });

  test('past the edge and inside a snap the photo stretches, and springs back', async ({
    openApp,
  }) => {
    const app = await openApp();
    await zoomedFirstCell(app);
    const box = await app.cellBox(0);
    await app.dragCell(0, box.width * 3, 0);
    const atEdge = await offsetX(app);
    const drawn = async () => {
      await nextFrames(app.page);
      return app.previewPixels();
    };
    const resting = await drawn();

    // Alt keeps the snap guides away, so only the stretch can change the picture.
    await app.page.keyboard.down('Alt');
    const center = await pressCell(app, 0);
    await app.page.mouse.move(center.x + 120, center.y, { steps: 4 });
    expect(await offsetX(app), 'the value stops at the edge').toBe(atEdge);
    await expect.poll(drawn).not.toBe(resting);
    await app.page.mouse.up();
    await app.page.keyboard.up('Alt');
    await expect.poll(drawn).toBe(resting);

    await app.dragCell(0, -box.width * atEdge, 0);
    expect(await offsetX(app)).toBe(0);
    const centered = await drawn();
    const again = await pressCell(app, 0);
    await app.page.mouse.move(again.x + 30, again.y, { steps: 4 });
    await app.page.mouse.move(again.x, again.y, { steps: 4 });
    // The same guides are on the screen at both points.
    const onTheSnap = await drawn();
    await app.page.mouse.move(again.x + 5, again.y, { steps: 2 });
    expect(await offsetX(app)).toBe(0);
    await expect.poll(drawn).not.toBe(onTheSnap);
    await app.page.mouse.up();
    await expect.poll(drawn).toBe(centered);
  });

  test('a release outside the sheet ends the drag', async ({ openApp }) => {
    const app = await openApp();
    await zoomedFirstCell(app);
    const center = await pressCell(app, 0);
    await app.page.mouse.move(center.x + 30, center.y, { steps: 4 });
    await app.page.mouse.move(5, 5, { steps: 4 });
    await app.page.mouse.up();
    const after = await app.project();
    await app.page.mouse.move(center.x, center.y);
    await app.page.mouse.move(center.x + 20, center.y, { steps: 4 });
    expect(await app.project(), 'a hover does not move the photo').toEqual(
      after,
    );
    await undo(app);
    expect(await app.project()).not.toEqual(after);
  });
});

test.describe('empty cells', () => {
  test('in photo editing, the release on an empty cell opens the file dialog', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos([LANDSCAPE]);
    await app.clickCell(0);
    const dialogs = fileDialogs(app.page);
    const center = await pressCell(app, 1);
    expect(await dialogs(), 'not yet at the press').toBe(0);
    const chooser = app.page.waitForEvent('filechooser');
    await app.page.mouse.move(center.x + 40, center.y, { steps: 4 });
    await app.page.mouse.up();
    await expect.poll(dialogs, 'the release opens it').toBe(1);
    await (await chooser).setFiles([PORTRAIT]);
    await app.waitUntilIdle();
    expect((await app.cells()).map((cell) => cell.photoNumber)).toEqual([
      0,
      1,
      null,
      null,
    ]);
  });
});

test.describe('touch', () => {
  test.skip(
    ({ browserName }) => browserName !== 'chromium',
    'Only Chromium can send real touch points to a page.',
  );
  const onPhone = { viewport: PHONE, hasTouch: true };

  /** Two fingers around the middle of cell 0, moved apart from one half distance to another. */
  async function pinch(app: InlayApp, from: number, to: number) {
    const touch = await touchScreen(app);
    const { x, y } = await app.cellCenter(0);
    const at = (half: number) => [
      { x: x - half, y, id: 1 },
      { x: x + half, y, id: 2 },
    ];
    await touch('touchStart', ...at(from));
    for (let step = 1; step <= 10; step++)
      await touch('touchMove', ...at(from + ((to - from) * step) / 10));
    return { touch, x, y };
  }

  test('a second finger means no tap, so no file dialog opens', async ({
    openApp,
  }) => {
    const app = await openApp('candidate', onPhone);
    await app.addPhotos([LANDSCAPE]);
    await app.clickCell(0);
    const touch = await touchScreen(app);
    const dialogs = fileDialogs(app.page);
    const empty = { ...(await app.cellCenter(1)), id: 1 };
    const second = { ...(await app.cellCenter(0)), id: 2 };
    await touch('touchStart', empty);
    await touch('touchStart', empty, second);
    await touch('touchEnd', second);
    await touch('touchEnd', empty);
    const chooser = app.page.waitForEvent('filechooser');
    await touch('touchStart', empty);
    await touch('touchEnd');
    await chooser;
    expect(await dialogs(), 'only the single finger tap opens one').toBe(1);
  });

  test('a cancelled touch ends a drag like a release', async ({ openApp }) => {
    const app = await openApp('candidate', onPhone);
    await zoomedFirstCell(app);
    const touch = await touchScreen(app);
    const { x, y } = await app.cellCenter(0);
    await expectOneUndoStep(app, async () => {
      await touch('touchStart', { x, y, id: 1 });
      for (const moved of [10, 20, 30])
        await touch('touchMove', { x: x + moved, y, id: 1 });
      await touch('touchCancel');
    });
    expect(await offsetX(app)).toBeGreaterThan(0);
  });

  test('after a pinch the finger that stays makes the photo jump', async ({
    openApp,
  }) => {
    const app = await openApp('candidate', onPhone);
    await app.addPhotos(FOUR_PHOTOS);
    await app.clickCell(0);
    const box = await app.cellBox(0);
    const { touch, x, y } = await pinch(app, 20, 44);
    await touch('touchEnd', { x: x + 44, y, id: 2 });
    await touch('touchMove', { x: x - 45, y, id: 1 });
    // The old app counts the whole way of this finger since the pinch began, not the last pixel.
    // That is 25 px, which is close enough to the third of the cell to snap there.
    expect(25 / box.width).toBeGreaterThan(1 / 6);
    await expect.poll(() => offsetX(app)).toBeCloseTo(-1 / 6, 6);
    await touch('touchEnd');
  });

  test('a small pinch offers Fit once', async ({ openApp }) => {
    const app = await openApp('candidate', withClock(onPhone));
    await app.addPhotos(FOUR_PHOTOS);
    await app.clickCell(0);
    await app.waitForNoMessage();
    const close = async () => (await pinch(app, 60, 30)).touch('touchEnd');
    await close();
    await expect(app.toast()).toContainText('Fit shows the whole photo.');
    await app.button('Use Fit', app.toast()).click();
    expect((await app.cell(0)).fitMode).toBe('fit');
    await app.page.keyboard.press('f');
    await app.page.clock.runFor(6_000);
    await close();
    expect(await app.read('isShowingToastOrProgress')).toBe(false);
  });

  test('the sheet keeps touch gestures to itself', async ({ openApp }) => {
    const app = await openApp('candidate', onPhone);
    await expect(app.canvas()).toHaveCSS('touch-action', 'none');
  });

  test('a swipe on the fold button hides and shows the tools', async ({
    openApp,
  }) => {
    const app = await openApp('candidate', onPhone);
    const swipe = async (name: string, moveY: number) => {
      const box = await app.button(name).boundingBox();
      const x = box!.x + box!.width / 2;
      const y = box!.y + box!.height / 2;
      await app.page.mouse.move(x, y);
      await app.page.mouse.down();
      await app.page.mouse.move(x, y + moveY, { steps: 3 });
      await app.page.mouse.up();
    };
    const layoutKey = app.button('Single');
    await swipe('Hide tools', -60);
    await expect(layoutKey, 'a swipe up keeps open tools').toBeVisible();
    await swipe('Hide tools', 60);
    await expect(layoutKey).toBeHidden();
    await swipe('Show tools', 60);
    await expect(layoutKey, 'a swipe down keeps them hidden').toBeHidden();
    await swipe('Show tools', -60);
    await expect(layoutKey).toBeVisible();
  });

  test('a tap on a tab opens hidden tools', async ({ openApp }) => {
    const app = await openApp('candidate', onPhone);
    await app.button('Hide tools').click();
    await expect(app.button('Single')).toBeHidden();
    await app.openTab('Layout');
    await expect(app.button('Single')).toBeVisible();
  });

  test('a tap on a cell opens hidden tools', async ({ openApp }) => {
    const app = await openApp('candidate', onPhone);
    await app.addPhotos([LANDSCAPE]);
    await app.button('Hide tools').click();
    await expect(app.button('Zoom')).toBeHidden();
    await app.clickCell(0);
    await expect(app.button('Zoom')).toBeVisible();
  });
});

test.describe('sheet canvas', () => {
  test('the preview is never wider than 1000 pixels', async ({ openApp }) => {
    const app = await openApp('candidate', pixelRatio(3));
    await expect
      .poll(() =>
        app.canvas().evaluate((canvas) => (canvas as HTMLCanvasElement).width),
      )
      .toBe(1000);
  });

  test('after a change of size it is drawn at once, not in the next frame', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos(FOUR_PHOTOS);
    await app.page.evaluate(() => {
      window.requestAnimationFrame = () => 0;
    });
    const read = () =>
      app.canvas().evaluate((element) => {
        const canvas = element as HTMLCanvasElement;
        const middle = canvas
          .getContext('2d')!
          .getImageData(canvas.width / 4, canvas.height / 4, 1, 1).data;
        return { width: canvas.width, opacity: middle[3] };
      });
    const before = await read();
    await app.page.setViewportSize({ width: 1440, height: 700 });
    await expect.poll(async () => (await read()).width).not.toBe(before.width);
    expect((await read()).opacity).toBe(255);
  });

  test('with reduced motion, a swap and an undo are done in one frame', async ({
    openApp,
  }) => {
    const app = await openApp('candidate', withClock());
    await app.addPhotos(FOUR_PHOTOS);
    await app.clickCell(0);
    await app.chooseTool('Swap');
    await pauseClock(app);
    const afterOneFrame = async (action: () => Promise<unknown>) => {
      await pass(app, 500);
      await action();
      await pass(app, 20);
      const first = await app.previewPixels();
      await pass(app, 500);
      expect(await app.previewPixels()).toBe(first);
    };
    await afterOneFrame(() => app.clickCell(1));
    await afterOneFrame(() => undo(app));
  });

  test('the sheet slides on a change of sheet, and not on Undo or Move left', async ({
    openApp,
  }) => {
    test.skip(
      test.info().project.name !== 'chromium',
      'Only Chromium can slow animations.',
    );
    const app = await openApp('candidate', { motion: 'no-preference' });
    await app.addPhotos([LANDSCAPE]);
    await app.chooseMenuItem('Add sheet');
    await app.chooseLayout('Single');
    await app.chooseLayout('Stacked');
    await expect(app.button('Sheet 2 of 2')).toBeVisible();
    await app.waitForQuietPage();
    const finishAnimations = () =>
      app.page.evaluate(() =>
        document.getAnimations().forEach((animation) => {
          // An endless one cannot be finished.
          if (animation.effect?.getTiming().iterations !== Infinity)
            animation.finish();
        }),
      );
    const x = async () => (await app.canvas().boundingBox())!.x;
    await finishAnimations();
    const rest = await x();
    await slowAnimations(app);
    const moves = async () => {
      await nextFrames(app.page);
      return Math.abs((await x()) - rest) > 5;
    };
    await app.button('Sheet 1 of 2').click();
    await expect.poll(moves, 'to another sheet').toBe(true);
    await finishAnimations();
    // This Undo goes back to sheet 2.
    await undo(app);
    expect((await app.project()).currentSheetIndex).toBe(1);
    expect(await moves(), 'Undo').toBe(false);
    await app.waitForQuietPage();
    await app.chooseMenuItem('Move left', app.button('Sheet 2 of 2'));
    expect(await moves(), 'Move left').toBe(false);
  });

  test('the highlight travels to the next tool', async ({ openApp }) => {
    test.skip(
      test.info().project.name !== 'chromium',
      'Only Chromium can slow animations.',
    );
    const app = await openApp('candidate', { motion: 'no-preference' });
    await app.openTab('Frame');
    await app.chooseTool('Margin');
    await app.waitForQuietPage();
    await slowAnimations(app);
    await app.chooseTool('Corners');
    await expect
      .poll(() =>
        app.page.evaluate(() =>
          document.getAnimations().some((animation) => {
            const effect = animation.effect as KeyframeEffect;
            return (
              effect.target?.getAttribute('aria-hidden') === 'true' &&
              effect.getKeyframes().some((frame) => 'transform' in frame)
            );
          }),
        ),
      )
      .toBe(true);
  });
});
