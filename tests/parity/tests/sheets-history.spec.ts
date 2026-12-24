import type { InlayApp } from '../harness/inlay-app.ts';
import { FOUR_PHOTOS, LANDSCAPE, PORTRAIT } from '../harness/photos.ts';
import { expect, test } from '../harness/test.ts';

const layouts = async (app: InlayApp) =>
  (await app.project()).sheets.map((sheet) => sheet.layoutId);
const currentSheet = async (app: InlayApp) =>
  (await app.project()).currentSheetIndex;
const filledCells = async (app: InlayApp) =>
  (await app.cells()).filter((cell) => cell.photoNumber !== null).length;

test.describe('sheets and history @cross-browser', () => {
  test('add, duplicate, move, and delete sheets', async ({ openApp }) => {
    const app = await openApp();
    await app.addPhotos([LANDSCAPE, PORTRAIT]);
    await app.chooseMenuItem('Add sheet');
    expect(await layouts(app)).toEqual(['g4', 'g4']);
    expect(await currentSheet(app)).toBe(1);
    await app.chooseLayout('Single');
    await app.chooseMenuItem('Duplicate sheet');
    expect(await layouts(app)).toEqual(['g4', 'one', 'one']);

    // A press on the current sheet of the strip opens its menu. The strip redraws late, so name the sheet.
    await app.chooseMenuItem('Move left', app.button('Sheet 3 of 3'));
    expect(await currentSheet(app)).toBe(1);
    await app.chooseMenuItem('Move left', app.button('Sheet 2 of 3'));
    expect(await layouts(app)).toEqual(['one', 'g4', 'one']);
    await app.chooseMenuItem('Move right', app.button('Sheet 1 of 3'));
    expect(await layouts(app)).toEqual(['g4', 'one', 'one']);
    await app.chooseMenuItem('Delete sheet', app.button('Sheet 2 of 3'));
    expect(await layouts(app)).toEqual(['g4', 'one']);

    await app.clickSheetButton('Sheet 2 of 2');
    expect(await currentSheet(app)).toBe(1);
    await app.clickSheetButton('Sheet 1 of 2');
    expect(await currentSheet(app)).toBe(0);
    await app.clickSheetButton('Add sheet');
    expect(await layouts(app)).toEqual(['g4', 'g4', 'one']);
  });

  test('the overview opens a sheet or adds one', async ({ openApp }) => {
    const app = await openApp();
    await app.chooseMenuItem('Add sheet');
    await app.clickSheetButton('All sheets');
    const overview = app.dialog('Sheets');
    await app.clickSheetButton('Sheet 1', overview);
    expect(await currentSheet(app)).toBe(0);
    await app.page.getByText('Sheet 1 of 2', { exact: true }).click();
    await app.clickSheetButton('Add sheet', overview);
    expect(await layouts(app)).toHaveLength(3);
  });

  test('a project stops at 24 sheets', async ({ openApp }) => {
    const app = await openApp();
    for (let sheet = 2; sheet <= 24; sheet++) {
      await app.chooseMenuItem('Add sheet');
    }
    expect(await layouts(app)).toHaveLength(24);
    await expect(app.button('Add sheet')).toHaveCount(0);
    await app.chooseMenuItem('Add sheet');
    expect(await layouts(app)).toHaveLength(24);
    await expect(app.toast()).toHaveText('A project can have up to 24 sheets.');
  });

  test('Clear sheet can be undone from its message', async ({ openApp }) => {
    const app = await openApp();
    await app.addPhotos(FOUR_PHOTOS);
    await app.chooseMenuItem('Clear sheet');
    expect(await filledCells(app)).toBe(0);
    await app.button('Undo', app.toast()).click();
    expect(await filledCells(app)).toBe(4);
  });

  test('Undo and Redo work with buttons and with Ctrl or Cmd + Z', async ({
    openApp,
  }) => {
    const app = await openApp();
    const paper = async () => (await app.project()).sheetStyle.paperSizeId;
    await expect(app.button('Undo')).toBeDisabled();
    await app.choosePaper('5×7 in');
    await app.button('Undo').click();
    expect(await paper()).toBe('4x6in');
    await app.button('Redo').click();
    expect(await paper()).toBe('5x7in');
    for (const [keys, expected] of [
      ['Control+z', '4x6in'],
      ['Control+Shift+z', '5x7in'],
      ['Meta+z', '4x6in'],
      ['Meta+Shift+z', '5x7in'],
    ] as const) {
      await app.page.keyboard.press(keys);
      expect(await paper(), keys).toBe(expected);
    }
  });

  test('history keeps 80 states, and Undo brings adjustments back', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.openTab('Adjust');
    await app.chooseTool('Contrast');
    await app.pressOnSlider('Shift+ArrowRight', 1);
    await app.button('Reset all').click();
    await app.button('Undo').click();
    expect((await app.project()).adjustments.contrast).toBe(10);
    await app.button('Redo').click();

    await app.openTab('Frame');
    await app.chooseTool('Background');
    for (let edit = 0; edit < 85; edit++)
      await app.button(edit % 2 ? 'White' : 'Cream').click();
    let steps = 0;
    for (; steps < 100 && (await app.button('Undo').isEnabled()); steps++)
      await app.button('Undo').click();
    expect(steps).toBe(79);
  });

  test('New project clears sheets and photos and keeps templates', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos(FOUR_PHOTOS);
    await app.chooseMenuItem('Templates');
    await app.page.getByRole('textbox', { name: 'Template name' }).fill('Kept');
    await app.button('Save', app.dialog('Templates')).click();
    await app.closeDialog('Templates');
    await app.chooseMenuItem('New project');
    await app.page
      .getByRole('menuitem', { name: 'Clear all sheets and photos' })
      .click();
    await expect.poll(() => app.read('readPhotos')).toEqual([]);
    expect(await layouts(app)).toEqual(['g4']);
    await expect(app.button('Undo')).toBeDisabled();
    await app.chooseMenuItem('Templates');
    await expect(
      app.dialog('Templates').getByText('Kept', { exact: true }),
    ).toBeVisible();
  });
});
