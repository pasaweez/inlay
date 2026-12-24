import { zoomCell } from '../harness/flows.ts';
import {
  expectOneUndoStep,
  pass,
  passCommitDelay,
  pauseClock,
  redo,
  undo,
  withClock,
} from '../harness/hands.ts';
import type { InlayApp } from '../harness/inlay-app.ts';
import { FOUR_PHOTOS, LANDSCAPE } from '../harness/photos.ts';
import {
  importTemplates,
  openTemplates,
  useTemplate,
} from '../harness/templates.ts';
import { expect, test } from '../harness/test.ts';

const project = (app: InlayApp) => app.project();
const currentSheet = async (app: InlayApp) =>
  (await project(app)).currentSheetIndex;
const paper = async (app: InlayApp) =>
  (await project(app)).sheetStyle.paperSizeId;
const layout = async (app: InlayApp) => (await project(app)).sheets[0].layoutId;
const offsetX = async (app: InlayApp) =>
  (await app.cell(0)).offsetXCellFraction;
const selectedTab = (app: InlayApp) =>
  app.page.getByRole('tab', { selected: true });

/** A wide photo in a tall cell, pushed to the left edge. */
async function pushedToLeftEdge(app: InlayApp) {
  await app.addPhotos([LANDSCAPE]);
  await app.clickCell(0);
  await app.chooseTool('Align');
  await app.button('Left').click();
  await app.finishCellEditing();
}

/** A change that is no change, which still saves a history step when something else moved. */
async function chooseTheBackgroundThatIsOn(app: InlayApp) {
  await app.openTab('Frame');
  await app.chooseTool('Background');
  await app.button('White').click();
}

test.describe('when a step is made', () => {
  for (const change of ['layout', 'template'] as const)
    test(`a new ${change} is saved in history before the drawing clamps the photo`, async ({
      openApp,
    }) => {
      const app = await openApp();
      await pushedToLeftEdge(app);
      const atEdge = await offsetX(app);
      if (change === 'layout') await app.chooseLayout('Stacked');
      else {
        await openTemplates(app);
        await importTemplates(
          app,
          // Another paper size makes the old app draw at once, before a late commit.
          JSON.stringify([
            { name: 'Wide', layoutId: 'v2', style: { size: 'sq' } },
          ]),
        );
        await useTemplate(app, 'Wide');
      }
      await expect.poll(() => offsetX(app)).toBeLessThan(atEdge - 0.001);
      await chooseTheBackgroundThatIsOn(app);
      await undo(app);
      expect(await layout(app), 'the clamp was a step of its own').toBe('v2');
      await undo(app);
      expect(await layout(app)).toBe('g4');
      await expect.poll(() => offsetX(app)).toBe(atEdge);
    });

  test('a new paper size clamps the photo first, then saves one step', async ({
    openApp,
  }) => {
    const app = await openApp();
    await pushedToLeftEdge(app);
    const atEdge = await offsetX(app);
    await app.choosePaper('6×6 in');
    await expect.poll(() => offsetX(app)).toBeLessThan(atEdge - 0.001);
    await chooseTheBackgroundThatIsOn(app);
    await undo(app);
    expect(await paper(app)).toBe('4x6in');
    expect(await offsetX(app)).toBe(atEdge);
  });

  test('Center, Align, Rotate, flip, Fit, Swap, and Remove are one step each', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos(FOUR_PHOTOS);
    await zoomCell(app, 0);
    await app.chooseTool('Align');
    await expectOneUndoStep(app, () => app.button('Top left').click());
    await expectOneUndoStep(app, () =>
      app.button('Center horizontally').click(),
    );
    await expectOneUndoStep(app, () => app.button('Rotate').click());
    await expectOneUndoStep(app, () => app.button('Flip horizontal').click());
    await expectOneUndoStep(app, () => app.chooseMenuItem('Flip vertical'));
    await app.chooseFitTool();
    await expectOneUndoStep(app, () =>
      app.button('Fit the whole photo').click(),
    );
    await app.chooseTool('Swap');
    await expectOneUndoStep(app, () => app.clickCell(1));
    await expectOneUndoStep(app, () => app.chooseMenuItem('Remove photo'));
  });
});

test.describe('where Undo takes the user', () => {
  test('to the sheet of the step', async ({ openApp }) => {
    const app = await openApp();
    await app.chooseMenuItem('Add sheet');
    await app.choosePaper('5×7 in');
    await app.choosePaper('210×297 mm');
    await app.clickSheetButton('Sheet 1 of 2');
    await undo(app);
    expect(await paper(app)).toBe('5x7in');
    expect(await currentSheet(app)).toBe(1);
  });

  test('a new sheet is in history before it is shown, so Redo stays behind', async ({
    openApp,
  }) => {
    const app = await openApp();
    for (const item of ['Add sheet', 'Duplicate sheet']) {
      const before = await currentSheet(app);
      await app.chooseMenuItem(item);
      await undo(app);
      await redo(app);
      expect(await currentSheet(app), item).toBe(before);
      await app.clickSheetButton(`Sheet ${before + 2} of ${before + 2}`);
    }
  });

  test('out of photo editing, when the photo is gone', async ({ openApp }) => {
    const app = await openApp();
    await app.addPhotos([LANDSCAPE]);
    await app.clickCell(0);
    await undo(app);
    expect(await app.read('readSelectedCellIndex')).toBeNull();
    await expect(app.button('Done')).toBeHidden();
    await expect(selectedTab(app)).toHaveText('Layout');
  });
});

test.describe('photo editing and the tabs', () => {
  test('it starts with Zoom, and every way out leads to the Layout tab', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos([LANDSCAPE]);
    await app.chooseMenuItem('Add sheet');
    await app.clickSheetButton('Sheet 1 of 2');
    const ways: [string, () => Promise<unknown>][] = [
      ['Done', () => app.finishCellEditing()],
      ['Escape', () => app.page.keyboard.press('Escape')],
      ['another sheet', () => app.clickSheetButton('Sheet 2 of 2')],
    ];
    for (const [way, leave] of ways) {
      await app.openTab('Frame');
      await app.clickCell(0);
      await expect(app.button('Zoom')).toHaveAttribute('aria-pressed', 'true');
      await app.chooseTool('Align');
      await leave();
      await expect(selectedTab(app), way).toHaveText('Layout');
    }
  });

  test('a tap on a tab ends it, also on the tab that looks active', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos([LANDSCAPE]);
    for (const tab of ['Frame', 'Layout', 'Layout'] as const) {
      await app.clickCell(0);
      await app.openTab(tab);
      expect(await app.read('readSelectedCellIndex'), tab).toBeNull();
      await expect(selectedTab(app)).toHaveText(tab);
    }
  });

  test('a sheet deleted during it leaves the mode with no selected cell', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.chooseMenuItem('Add sheet');
    await app.addPhotos([LANDSCAPE]);
    await app.clickCell(0);
    await app.chooseMenuItem('Delete sheet', app.button('Sheet 2 of 2'));
    expect(await app.read('readSelectedCellIndex')).toBeNull();
    await expect(app.button('Done')).toBeVisible();
    await expect(app.page.getByText('Photo', { exact: true })).toBeVisible();
  });
});

test.describe('sheet actions', () => {
  test('delete shows the sheet before, and the first one stays first', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.chooseMenuItem('Add sheet');
    await app.chooseLayout('Single');
    await app.chooseMenuItem('Add sheet');
    await app.chooseLayout('Stacked');
    await app.clickSheetButton('Sheet 2 of 3');
    const shown = async () => ({
      index: await currentSheet(app),
      layouts: (await project(app)).sheets.map((sheet) => sheet.layoutId),
    });
    await app.chooseMenuItem('Delete sheet', app.button('Sheet 2 of 3'));
    expect(await shown()).toEqual({ index: 0, layouts: ['g4', 'v2'] });
    await app.chooseMenuItem('Delete sheet', app.button('Sheet 1 of 2'));
    expect(await shown()).toEqual({ index: 0, layouts: ['v2'] });
  });

  test('the Undo of "Clear sheet" works from another sheet, not after a new layout', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos(FOUR_PHOTOS);
    await app.chooseMenuItem('Add sheet');
    await app.clickSheetButton('Sheet 1 of 2');
    const filled = async () =>
      (await project(app)).sheets[0].cells.filter(
        (cell) => cell.photoNumber !== null,
      ).length;

    await app.chooseMenuItem('Clear sheet');
    await app.clickSheetButton('Sheet 2 of 2');
    await app.button('Undo', app.toast()).click();
    expect(await filled()).toBe(4);
    expect(await currentSheet(app)).toBe(0);

    await app.chooseMenuItem('Clear sheet');
    await app.chooseLayout('Single');
    await app.button('Undo', app.toast()).click();
    expect(await filled()).toBe(0);
    expect(await layout(app)).toBe('one');
  });

  test('"Apply to all" with nothing to change still answers, and sets new photos', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos([LANDSCAPE]);
    await app.clickCell(0);
    await app.chooseFitTool();
    await app.button('Apply Fill to all photos').click();
    await expect(app.toast()).toHaveText('All photos already use Fill');
    await app.button('Fit the whole photo').click();
    await app.button('Apply Fit to all photos').click();
    await expect(app.toast()).toHaveText('New photos will use Fit');
    expect((await project(app)).sheetStyle.defaultFitMode).toBe('fit');
  });
});

test.describe('autosave', () => {
  test('a change of sheet is saved, and makes no step', async ({ openApp }) => {
    const app = await openApp('candidate', withClock());
    await app.chooseMenuItem('Add sheet');
    await app.page.clock.runFor(1_000);
    await app.clickSheetButton('Sheet 1 of 2');
    await pauseClock(app);
    await pass(app, 600);
    expect(await app.read('hasUnsavedChanges')).toBe(false);
    await app.reload();
    expect(await currentSheet(app)).toBe(0);
  });

  test('it waits 500 ms and then saves the newest project, a running drag too', async ({
    openApp,
  }) => {
    const app = await openApp('candidate', withClock());
    await app.addPhotos(FOUR_PHOTOS);
    await zoomCell(app, 0);
    await pauseClock(app);
    await passCommitDelay(app);
    await pass(app, 500);
    await app.button('Flip horizontal').click();
    const center = await app.cellCenter(0);
    await app.page.mouse.move(center.x, center.y);
    await app.page.mouse.down();
    await app.page.mouse.move(center.x + 30, center.y, { steps: 3 });
    await pass(app, 400);
    expect(await app.read('hasUnsavedChanges'), 'at 400 ms').toBe(true);
    await pass(app, 200);
    expect(await app.read('hasUnsavedChanges'), 'at 600 ms').toBe(false);
    await app.page.mouse.up();
  });

  test('a save that fails says so once', async ({ openApp }) => {
    const app = await openApp(
      'candidate',
      withClock({
        prepare: (page) =>
          page.addInitScript(() => {
            // oxlint-disable-next-line typescript/unbound-method -- called with .call below
            const put = IDBObjectStore.prototype.put;
            IDBObjectStore.prototype.put = function (
              value: unknown,
              key?: IDBValidKey,
            ) {
              if (this.name === 'kv')
                throw new DOMException('full', 'QuotaExceededError');
              return put.call(this, value, key);
            };
          }),
      }),
    );
    await expect
      .poll(async () => {
        await app.page.clock.runFor(100);
        return app.toast().textContent();
      })
      .toBe("Couldn't save your work in this browser.");
    await app.page.clock.runFor(3_000);
    await app.choosePaper('5×7 in');
    await app.page.clock.runFor(700);
    expect(await app.read('isShowingToastOrProgress')).toBe(false);
  });
});
