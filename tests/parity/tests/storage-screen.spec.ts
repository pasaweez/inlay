import { editHeavily } from '../harness/flows.ts';
import {
  LEGACY_PROJECT,
  LEGACY_TEMPLATE_FILE,
  LEGACY_TEMPLATES,
} from '../harness/old/stored-format.ts';
import { FOUR_PHOTOS, PORTRAIT } from '../harness/photos.ts';
import { seedStorage } from '../harness/storage.ts';
import { targetFor } from '../harness/targets.ts';
import {
  importTemplates,
  openTemplates,
  useTemplate,
} from '../harness/templates.ts';
import { expect, PHONE, test } from '../harness/test.ts';

const sides = (value: number) => ({
  top: value,
  right: value,
  bottom: value,
  left: value,
});

test.describe('stored data @cross-browser', () => {
  test('a reload keeps the project and the photos, and starts a new history', async ({
    openApp,
  }) => {
    const app = await openApp();
    await editHeavily(app);
    const project = await app.project();
    const image = await app.exportImage();
    await app.waitUntilSaved();
    await app.reload();
    expect(await app.project()).toEqual(project);
    expect((await app.exportImage()).equals(image)).toBe(true);
    await expect(app.button('Undo')).toBeDisabled();
  });
});

test.describe('data from earlier versions', () => {
  test('an old project opens with its values translated', async ({
    openApp,
    serverOrigin,
  }) => {
    const { url } = targetFor('candidate', serverOrigin);
    const app = await openApp('candidate', {
      prepare: (page) => seedStorage(page, url, LEGACY_PROJECT),
    });
    await expect(app.toast()).toContainText(
      '1 photo was only saved as a preview',
    );
    const project = await app.project();
    expect(project.currentSheetIndex).toBe(0);
    expect(project.sheetStyle).toEqual({
      marginPercent: sides(5),
      spacingPercent: 2,
      cornerRadiusPercent: 1,
      backgroundColor: '#f3efe6',
      paperSizeId: '4x6in',
      isLandscape: false,
      defaultFitMode: 'fill',
      isBorderlessPrint: false,
    });
    expect(project.adjustments).toEqual({
      contrast: 10,
      brightness: 0,
      blackPoint: 0,
      saturation: 0,
      warmth: 0,
      tint: 0,
    });
    expect(
      project.sheets[0].cells.map((cell) => [
        cell.photoNumber,
        cell.zoomRatio,
        cell.fitMode,
      ]),
    ).toEqual([
      [0, 1.5, 'fill'],
      [null, 1, 'fill'],
      [1, 1, 'fill'],
      [null, 1, 'fill'],
    ]);
    const photos = (await app.read('readPhotos'))
      .map((photo) => photo.fileName)
      .sort();
    expect(photos).toEqual(['from-blob.png', 'preview-only.png']);
  });

  test('a stored template with `pad` becomes margins', async ({
    openApp,
    serverOrigin,
  }) => {
    const { url } = targetFor('candidate', serverOrigin);
    const app = await openApp('candidate', {
      prepare: (page) => seedStorage(page, url, LEGACY_TEMPLATES),
    });
    await openTemplates(app);
    await useTemplate(app, 'Old padding');
    expect((await app.project()).sheetStyle.marginPercent).toEqual(sides(2));
  });

  test('an old template file is imported and translated', async ({
    openApp,
  }) => {
    const app = await openApp();
    await openTemplates(app);
    await importTemplates(app, LEGACY_TEMPLATE_FILE);
    await expect(app.toast()).toHaveText('Imported 1 template');
    await useTemplate(app, 'Old file');
    const project = await app.project();
    expect(project.sheets[0].layoutId).toBe('v2');
    expect(project.sheetStyle.marginPercent).toEqual(sides(6));
    expect(project.sheetStyle.paperSizeId).toBe('4x6in');
    expect(project.adjustments.warmth).toBe(5);
    expect(project.sheets[0].cells[0].zoomRatio).toBe(2);
  });
});

test.describe('screen sizes', () => {
  test('a phone has no sideways scroll, and hidden tools stay hidden', async ({
    openApp,
  }) => {
    const app = await openApp('candidate', { viewport: PHONE });
    await app.addPhotos(FOUR_PHOTOS);
    for (const tab of ['Layout', 'Frame', 'Adjust', 'Photos'] as const) {
      await app.openTab(tab);
      const overflow = await app.page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      expect(overflow, tab).toBeLessThanOrEqual(0);
    }
    await app.openTab('Layout');
    await app.button('Hide tools').click();
    await expect(app.button('Show tools')).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await expect(app.button('Single')).toBeHidden();
    await app.reload();
    await expect(app.button('Single')).toBeHidden();
    // The old app gives this button the wrong name after a reload (a known bug), so either name is accepted.
    await app.button(/^(Show|Hide) tools$/).click();
    await expect(app.button('Single')).toBeVisible();
  });

  test('the first selection shows its hint once', async ({ openApp }) => {
    const app = await openApp();
    await app.addPhotos([PORTRAIT]);
    await app.clickCell(0);
    await expect(app.toast()).toHaveText('Drag to move. Pinch to zoom.');
    await app.finishCellEditing();
    await app.waitForNoMessage();
    await app.clickCell(0);
    expect(await app.read('isShowingToastOrProgress')).toBe(false);
  });
});
