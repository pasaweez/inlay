import {
  frameWithSpacingAndCorners,
  setAllAdjustments,
  zoomCell,
} from '../harness/flows.ts';
import type { InlayApp } from '../harness/inlay-app.ts';
import { FOUR_PHOTOS } from '../harness/photos.ts';
import {
  chooseTemplateAction,
  exportTemplates,
  importTemplates,
  openTemplates,
  saveTemplate,
  useTemplate,
} from '../harness/templates.ts';
import { expect, test } from '../harness/test.ts';

const rows = (app: InlayApp) =>
  app.dialog('Templates').getByRole('button', { name: /^More for / });
const names = (app: InlayApp) =>
  rows(app).evaluateAll((buttons) =>
    buttons.map((button) =>
      button.getAttribute('aria-label')!.slice('More for '.length),
    ),
  );

const BUILT_IN = ['Brother Glossy', 'A4 contact sheet'];

test.describe('templates @cross-browser', () => {
  test('a saved template restores layout, frame, adjustments, and photo positions', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos(FOUR_PHOTOS);
    await setAllAdjustments(app);
    await frameWithSpacingAndCorners(app);
    await zoomCell(app, 1);
    await app.dragCell(1, 30, 20);
    await app.settleEdit();
    await app.finishCellEditing();
    const saved = await app.project();
    const savedImage = await app.exportImage();
    await openTemplates(app);
    await saveTemplate(app, 'Mine');
    await app.closeDialog('Templates');

    await openTemplates(app);
    await useTemplate(app, 'A4 contact sheet');
    await expect(app.toast()).toHaveText('Using A4 contact sheet');
    expect((await app.project()).sheetStyle.paperSizeId).toBe('a4');
    expect((await app.cells()).length).toBe(16);

    await openTemplates(app);
    await useTemplate(app, 'Mine');
    expect(await app.project()).toEqual(saved);
    expect((await app.exportImage()).equals(savedImage)).toBe(true);
  });

  test('rename, duplicate, delete, and undo the delete', async ({
    openApp,
  }) => {
    const app = await openApp();
    await openTemplates(app);
    expect(await names(app)).toEqual(BUILT_IN);
    await saveTemplate(app, 'Mine');
    await chooseTemplateAction(app, 'Mine', 'Rename');
    // The rename field has the same name as the field for a new template, and sits below it.
    const field = app
      .dialog('Templates')
      .getByRole('textbox', { name: 'Template name' })
      .last();
    await field.fill('Renamed');
    await field.press('Enter');
    await chooseTemplateAction(app, 'Renamed', 'Duplicate');
    expect(await names(app)).toEqual([...BUILT_IN, 'Renamed', 'Renamed copy']);
    await chooseTemplateAction(app, 'Renamed copy', 'Delete');
    expect(await names(app)).toEqual([...BUILT_IN, 'Renamed']);
    await app.button('Undo', app.toast()).click();
    expect(await names(app)).toEqual([...BUILT_IN, 'Renamed', 'Renamed copy']);
    await app.page.reload();
    await openTemplates(app);
    expect(await names(app)).toEqual([...BUILT_IN, 'Renamed', 'Renamed copy']);
  });

  test('a built-in template can be updated and reset', async ({ openApp }) => {
    const app = await openApp();
    await openTemplates(app);
    const dialog = app.dialog('Templates');
    await expect(
      dialog.getByText('Grid of 4 · 2:3 · Default', { exact: true }),
    ).toBeVisible();
    await app.closeDialog('Templates');
    await app.chooseLayout('Single');
    await openTemplates(app);
    await chooseTemplateAction(app, 'Brother Glossy', 'Update from this sheet');
    await expect(
      dialog.getByText('Single · 2:3 · Default, edited', { exact: true }),
    ).toBeVisible();
    await chooseTemplateAction(app, 'Brother Glossy', 'Reset to default');
    await expect(
      dialog.getByText('Grid of 4 · 2:3 · Default', { exact: true }),
    ).toBeVisible();
  });

  test('templates go out to a file and come back', async ({ openApp }) => {
    const app = await openApp();
    await app.choosePaper('5×7 in');
    await openTemplates(app);
    await saveTemplate(app, 'Travels');
    const file = await exportTemplates(app);
    expect(file.fileName).toBe('inlay-templates.json');
    const [exported] = JSON.parse(file.bytes.toString('utf8')) as Record<
      string,
      unknown
    >[];
    expect(exported).toMatchObject({
      name: 'Travels',
      version: 4,
      layoutId: 'g4',
    });

    await chooseTemplateAction(app, 'Travels', 'Delete');
    await importTemplates(app, file.bytes);
    await expect(app.toast()).toHaveText('Imported 1 template');
    expect(await names(app)).toEqual([...BUILT_IN, 'Travels']);
    await app.closeDialog('Templates');
    await app.choosePaper('4×6 in');
    await openTemplates(app);
    await useTemplate(app, 'Travels');
    expect((await app.project()).sheetStyle.paperSizeId).toBe('5x7in');
  });

  for (const [kind, contents] of [
    ['text that is not JSON', 'this is not JSON'],
    ['JSON that is not a list', '{"name":"x"}'],
    ['a list with no usable template', '[{"name":"x","layoutId":"nope"}]'],
  ] as const)
    test(`import refuses ${kind}`, async ({ openApp }) => {
      const app = await openApp();
      await openTemplates(app);
      await importTemplates(app, contents);
      await expect(app.toast()).toHaveText("That file isn't a template.");
      expect(await names(app)).toEqual(BUILT_IN);
    });
});
