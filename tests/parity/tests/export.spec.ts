import { ADJUSTMENT_NAMES, manyPhotos, PAPERS } from '../harness/flows.ts';
import { decodePng, pixelAt, readJpegInfo } from '../harness/images.ts';
import type { InlayApp } from '../harness/inlay-app.ts';
import { FOUR_PHOTOS, LANDSCAPE } from '../harness/photos.ts';
import { expect, test } from '../harness/test.ts';
import { readZipEntries } from '../harness/zip.ts';

const FIXED_TIME = new Date('2026-03-15T10:30:00Z');

async function saveWith(app: InlayApp, button: string) {
  const dialog = app.dialog('Export');
  return app.captureSavedFile(() => app.button(button, dialog).click());
}

/** Fills 4 cells on sheet 1, leaves sheet 2 empty, and puts 1 photo on sheet 3. */
async function twoFilledSheets(app: InlayApp) {
  await app.addPhotos(FOUR_PHOTOS);
  await app.chooseMenuItem('Add sheet');
  await app.chooseMenuItem('Add sheet');
  await app.addPhotos([LANDSCAPE]);
}

test.describe('export @cross-browser', () => {
  test('Export needs a photo', async ({ openApp }) => {
    const app = await openApp();
    await expect(app.button('Export')).toBeDisabled();
    await app.addPhotos([LANDSCAPE]);
    await expect(app.button('Export')).toBeEnabled();
  });

  test('every paper has its two sizes and its print density', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos(FOUR_PHOTOS);
    for (const paper of PAPERS)
      for (const landscape of paper.widthMm === paper.heightMm
        ? [false]
        : [false, true]) {
        await app.choosePaper(paper.name);
        if (paper.widthMm !== paper.heightMm)
          await app.button(landscape ? 'Landscape' : 'Portrait').click();
        const sizes = landscape ? paper.landscapePixels : paper.pixels;
        for (const [index, [width, height]] of sizes.entries()) {
          const info = readJpegInfo(
            await app.exportImage({ format: 'JPG', doubleSize: index === 1 }),
          );
          const label = `${paper.name} landscape=${landscape} x${index + 1}`;
          expect([info.width, info.height], label).toEqual([width, height]);
          if (paper.dpi)
            expect(info.dpi, label).toEqual([
              paper.dpi * (index + 1),
              paper.dpi * (index + 1),
            ]);
        }
      }
  });

  test('PNG has the same size as JPG', async ({ openApp }) => {
    const app = await openApp();
    await app.addPhotos(FOUR_PHOTOS);
    const png = decodePng(await app.exportImage({ format: 'PNG' }));
    expect([png.width, png.height]).toEqual([1200, 1800]);
  });

  test('Save file saves the current sheet as a dated file', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos(FOUR_PHOTOS);
    await app.page.clock.setFixedTime(FIXED_TIME);
    for (const format of ['JPG', 'PNG'] as const) {
      const shown = await app.exportImage({ format });
      await app.openExport();
      const saved = await saveWith(app, 'Save file');
      expect(saved.fileName).toBe(
        `inlay-20260315-1030.${format.toLowerCase()}`,
      );
      expect(saved.bytes.equals(shown)).toBe(true);
      await app.closeDialog('Export');
    }
  });

  test('all sheets: one file per filled sheet, a ZIP, and the viewer', async ({
    openApp,
  }) => {
    const app = await openApp();
    await twoFilledSheets(app);
    await app.page.clock.setFixedTime(FIXED_TIME);
    const dialog = await app.openExport();
    await app.button('All sheets', dialog).click();
    await expect(
      dialog.getByRole('button', { name: /^View sheet / }),
    ).toHaveCount(2);

    const first = await app.captureSavedFile(() =>
      app
        .button(/^Save$/, dialog)
        .first()
        .click(),
    );
    expect(first.fileName).toBe('inlay-20260315-1030-01.jpg');
    const zip = await saveWith(app, 'Download all as ZIP');
    expect(zip.fileName).toBe('inlay-20260315-1030.zip');
    const entries = readZipEntries(zip.bytes);
    expect(entries.map((entry) => entry.name)).toEqual([
      'inlay-01.jpg',
      'inlay-02.jpg',
    ]);
    expect(entries[0].bytes.equals(first.bytes)).toBe(true);
    expect(entries[1].bytes.equals(first.bytes)).toBe(false);

    await app.button('View sheet 1 larger', dialog).click();
    const viewer = app.dialog('Exported image');
    await expect(viewer.getByText('Sheet 1 · 1 of 2')).toBeVisible();
    await expect(app.button('Previous sheet', viewer)).toBeDisabled();
    await app.button('Next sheet', viewer).click();
    await expect(viewer.getByText('Sheet 3 · 2 of 2')).toBeVisible();
    await expect(app.button('Next sheet', viewer)).toBeDisabled();
    await app.page.keyboard.press('Escape');
    await expect(viewer).toBeHidden();
    await expect(dialog).toBeVisible();
    await app.page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('Save images hands every filled sheet to the share sheet', async ({
    openApp,
  }) => {
    const app = await openApp('candidate', {
      prepare: (page) =>
        page.addInitScript(() => {
          const shared: string[] = [];
          Object.assign(window, { sharedFiles: shared });
          Object.assign(navigator, {
            canShare: () => true,
            share: ({ files }: { files: File[] }) => {
              shared.push(...files.map((file) => `${file.name} ${file.type}`));
              return Promise.resolve();
            },
          });
        }),
    });
    await twoFilledSheets(app);
    await app.page.clock.setFixedTime(FIXED_TIME);
    const dialog = await app.openExport();
    await app.button('All sheets', dialog).click();
    await app.button('Save 2 images', dialog).click();
    await expect
      .poll(() =>
        app.page.evaluate(
          () => (window as unknown as { sharedFiles: string[] }).sharedFiles,
        ),
      )
      .toEqual([
        'inlay-20260315-1030-01.jpg image/jpeg',
        'inlay-20260315-1030-02.jpg image/jpeg',
      ]);
  });

  test('borderless print keeps the size, changes the pixels, and remembers the edge allowance', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos(manyPhotos(4));
    const plain = await app.exportImage();
    await app.setBorderless(true);
    const borderless = await app.exportImage();
    expect([decodePng(borderless).width, decodePng(borderless).height]).toEqual(
      [1200, 1800],
    );
    expect(borderless.equals(plain)).toBe(false);

    const dialog = await app.openExport();
    await expect(dialog.getByText('Standard · 2 / 3 mm')).toBeVisible();
    await app.button(/^Edge allowance/, dialog).click();
    const edges = app.dialog('Edge allowance');
    const top = edges.getByRole('spinbutton', { name: 'Top' });
    await app.button('More', top).click();
    await expect(top).toContainText('3.5 mm');
    await edges.getByRole('spinbutton', { name: 'Left' }).press('End');
    await expect(edges.getByText(/the print was scaled/)).toBeVisible();
    await edges.getByRole('spinbutton', { name: 'Left' }).press('Home');
    await edges.getByRole('spinbutton', { name: 'Left' }).press('ArrowUp');
    await expect(edges.getByText(/the print was scaled/)).toBeHidden();
    await app.button('Save', edges).click();
    await expect(dialog.getByText('T 3.5 · B 3 · L 0.5 · R 2')).toBeVisible();
    await app.closeDialog('Export');
    expect((await app.exportImage()).equals(borderless)).toBe(false);

    await app.waitUntilSaved();
    await app.reload();
    await app.openExport();
    await expect(
      app.dialog('Export').getByText('T 3.5 · B 3 · L 0.5 · R 2'),
    ).toBeVisible();
    await expect(app.dialog('Export').getByRole('switch')).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  test('the edge test sheet and the color test sheet are 4×6 images', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos([LANDSCAPE]);
    await app.page.clock.setFixedTime(FIXED_TIME);
    await app.setBorderless(true);
    const dialog = await app.openExport();
    const color = await app.imageFromViewer(() =>
      app.button(/^Color test sheet/, dialog).click(),
    );
    await app.button(/^Edge allowance/, dialog).click();
    const edges = app.dialog('Edge allowance');
    const shown = await app.imageFromViewer(() =>
      app.button('Open image', edges).click(),
    );
    const saved = await app.captureSavedFile(() =>
      app.button('Save test sheet', edges).click(),
    );
    expect(saved.fileName).toBe('inlay-edge-test-4x6.jpg');
    expect(saved.bytes.equals(shown)).toBe(true);
    for (const sheet of [color, shown])
      expect(readJpegInfo(sheet)).toEqual({
        width: 1200,
        height: 1800,
        dpi: [300, 300],
      });
  });

  test('each adjustment changes the exported pixels', async ({ openApp }) => {
    const app = await openApp();
    await app.addPhotos([LANDSCAPE]);
    await app.openTab('Adjust');
    let previous = await app.exportImage();
    for (const name of ADJUSTMENT_NAMES) {
      await app.chooseTool(name);
      await app.pressOnSlider('Shift+ArrowRight', 2);
      const next = await app.exportImage();
      expect(pixelAt(next, 0.25, 0.25), name).not.toEqual(
        pixelAt(previous, 0.25, 0.25),
      );
      previous = next;
    }
  });
});
