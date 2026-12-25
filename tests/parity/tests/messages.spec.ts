// Toasts, menus, dialogs, keys, and the Export dialog.
import { decodePng, pixelAt, readJpegInfo } from '../harness/images.ts';
import { pass, pauseClock, withClock } from '../harness/hands.ts';
import type { InlayApp } from '../harness/inlay-app.ts';
import { LEGACY_PROJECT } from '../harness/old/stored-format.ts';
import { FOUR_PHOTOS, LANDSCAPE, PORTRAIT } from '../harness/photos.ts';
import { seedStorage } from '../harness/storage.ts';
import { targetFor } from '../harness/targets.ts';
import {
  chooseTemplateAction,
  openTemplates,
  saveTemplate,
} from '../harness/templates.ts';
import {
  DESKTOP,
  expect,
  PHONE,
  test,
  type OpenOptions,
} from '../harness/test.ts';

const FIXED_TIME = new Date('2026-03-15T10:30:00Z');

const menu = (app: InlayApp) => app.page.getByRole('menu');
const menuItem = (app: InlayApp, name: string) =>
  app.page.getByRole('menuitem', { name, exact: true });
const showsMessage = (app: InlayApp) => app.isShowingMessage();

test.describe('toasts', () => {
  test('one stays 2.6 s, and 5 s with an action', async ({ openApp }) => {
    const app = await openApp('candidate', withClock());
    await app.addPhotos([LANDSCAPE]);
    await openTemplates(app);
    await pauseClock(app);
    await saveTemplate(app, 'Mine');
    await expect(app.toast()).toHaveText('Template saved');
    await pass(app, 2_500);
    expect(await showsMessage(app)).toBe(true);
    await pass(app, 200);
    expect(await showsMessage(app)).toBe(false);

    await app.button('Close', app.dialog('Templates')).click();
    await pass(app, 500);
    await app.button('More').click();
    await menuItem(app, 'Clear sheet').click();
    await expect(app.toast()).toContainText('Sheet cleared');
    await pass(app, 4_900);
    expect(await showsMessage(app)).toBe(true);
    await pass(app, 200);
    expect(await showsMessage(app)).toBe(false);
  });
});

test.describe('menus and dialogs', () => {
  // On a sharp screen Radix changes the box around the menu. It once put the menu 52 px too low.
  for (const viewport of [DESKTOP, PHONE])
    test(`a menu opens at its button on a sharp screen, ${viewport.width} px wide`, async ({
      openApp,
    }) => {
      const readMenuBox = async (role: 'reference' | 'candidate') => {
        const app = await openApp(role, { viewport, deviceScaleFactor: 2 });
        await app.button('More').click();
        return menu(app).boundingBox();
      };
      expect(await readMenuBox('candidate')).toEqual(
        await readMenuBox('reference'),
      );
    });

  test('a menu takes the focus, and "Clear sheet" is off on an empty sheet', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.button('More').click();
    await expect(menuItem(app, 'Templates')).toBeFocused();
    await expect(menuItem(app, 'Clear sheet')).toBeDisabled();
    await app.page.keyboard.press('Escape');
    await app.addPhotos([LANDSCAPE]);
    await app.button('More').click();
    await expect(menuItem(app, 'Clear sheet')).toBeEnabled();
  });

  test('Escape closes a menu before the dialog under it', async ({
    openApp,
  }) => {
    const app = await openApp();
    const dialog = await openTemplates(app);
    await app.button('More for Brother Glossy').click();
    await app.page.keyboard.press('Escape');
    await expect(menu(app)).toBeHidden();
    await expect(dialog).toBeVisible();
    await app.page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('Escape while renaming a template keeps the dialog', async ({
    openApp,
  }) => {
    const app = await openApp();
    const dialog = await openTemplates(app);
    await saveTemplate(app, 'Mine');
    await chooseTemplateAction(app, 'Mine', 'Rename');
    const name = dialog.getByRole('textbox', { name: 'Template name' }).last();
    await name.fill('Other');
    await name.press('Escape');
    await expect(dialog).toBeVisible();
    await expect(app.button('More for Mine')).toBeVisible();
  });

  test('a click beside a dialog closes it', async ({ openApp }) => {
    const app = await openApp();
    const dialog = await openTemplates(app);
    await app.page.mouse.click(20, 20);
    await expect(dialog).toBeHidden();
  });
});

test.describe('keys', () => {
  test('F does nothing while a dialog is open', async ({ openApp }) => {
    const app = await openApp();
    await app.addPhotos([LANDSCAPE]);
    await app.chooseMenuItem('Add sheet');
    await app.addPhotos([PORTRAIT]);
    await app.clickCell(0);
    await app.clickSheetButton('All sheets');
    await app.page.keyboard.press('f');
    expect((await app.cell(0)).fitMode).toBe('fill');
    await app.closeDialog('Sheets');
    await app.page.keyboard.press('f');
    expect((await app.cell(0)).fitMode).toBe('fit');
  });

  test('the undo keys do nothing while typing', async ({ openApp }) => {
    const app = await openApp();
    await app.choosePaper('5×7 in');
    const dialog = await openTemplates(app);
    await dialog
      .getByRole('textbox', { name: 'Template name' })
      .press('Control+z');
    expect((await app.project()).sheetStyle.paperSizeId).toBe('5x7in');
  });
});

test.describe('hold for original', () => {
  async function adjusted(app: InlayApp) {
    await app.addPhotos([LANDSCAPE]);
    await app.openTab('Adjust');
    await app.chooseTool('Contrast');
    await app.pressOnSlider('Shift+ArrowRight', 5);
    const after = await app.previewPixels();
    return after;
  }
  const holdButton = (app: InlayApp) => app.button('Hold to see the original');

  test('it shows the original until the key, the button, or the window lets go', async ({
    openApp,
  }) => {
    const app = await openApp();
    const after = await adjusted(app);
    const shows = async (original: boolean, message: string) => {
      const poll = expect.poll(() => app.previewPixels(), message);
      if (original) await poll.not.toBe(after);
      else await poll.toBe(after);
    };
    const holds: [string, () => Promise<unknown>, () => Promise<unknown>][] = [
      [
        'release of the key',
        () => app.page.keyboard.down('\\'),
        () => app.page.keyboard.up('\\'),
      ],
      [
        'the window loses focus',
        () => app.page.keyboard.down('\\'),
        async () => {
          await app.page.evaluate(() => dispatchEvent(new Event('blur')));
        },
      ],
      [
        'release of the pointer outside the button',
        async () => {
          await holdButton(app).hover();
          await app.page.mouse.down();
        },
        async () => {
          await app.page.mouse.move(5, 5);
          await app.page.mouse.up();
        },
      ],
      [
        'the button loses focus',
        async () => {
          await holdButton(app).focus();
          await app.page.keyboard.down(' ');
        },
        () => holdButton(app).blur(),
      ],
    ];
    for (const [name, hold, release] of holds) {
      await hold();
      await shows(true, `held: ${name}`);
      await release();
      await shows(false, name);
      await app.page.keyboard.up('\\');
      await app.page.keyboard.up(' ');
    }
  });

  test('its button has no context menu', async ({ openApp }) => {
    const app = await openApp();
    await app.addPhotos([LANDSCAPE]);
    const prevented = await holdButton(app).evaluate(
      (button) =>
        !button.dispatchEvent(
          new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
        ),
    );
    expect(prevented).toBe(true);
  });
});

test.describe('export dialog', () => {
  async function twoSheets(app: InlayApp) {
    await app.addPhotos(FOUR_PHOTOS);
    await app.chooseMenuItem('Add sheet');
    await app.chooseMenuItem('Add sheet');
    await app.addPhotos([LANDSCAPE]);
  }

  async function allSheets(app: InlayApp) {
    const dialog = await app.openExport();
    await app.button('All sheets', dialog).click();
    return dialog;
  }

  test('Save in the list numbers the sheets that have photos', async ({
    openApp,
  }) => {
    const app = await openApp();
    await twoSheets(app);
    await app.page.clock.setFixedTime(FIXED_TIME);
    const dialog = await allSheets(app);
    const saved = await app.captureSavedFile(() =>
      app
        .button(/^Save$/, dialog)
        .last()
        .click(),
    );
    expect(saved.fileName).toBe('inlay-20260315-1030-02.jpg');
  });

  test('a saved file is made again after a new color, size, or format', async ({
    openApp,
  }) => {
    const app = await openApp();
    await twoSheets(app);
    const dialog = await allSheets(app);
    const save = () =>
      app.captureSavedFile(() =>
        dialog
          .getByRole('button', { name: /^Saved?$/ })
          .first()
          .click(),
      );
    expect(readJpegInfo((await save()).bytes).width).toBe(1200);
    await app.chooseExportOptions({ doubleSize: true });
    expect(readJpegInfo((await save()).bytes).width).toBe(2400);
    await app.chooseExportOptions({ format: 'PNG' });
    const png = (await save()).bytes;
    expect(decodePng(png).width).toBe(2400);
    await app.closeDialog('Export');
    await app.openTab('Adjust');
    await app.chooseTool('Contrast');
    await app.pressOnSlider('Shift+ArrowRight', 3);
    await app.openExport();
    expect((await save()).bytes.equals(png)).toBe(false);
  });

  const shareStub = (share: 'record' | 'abort' | 'fail'): OpenOptions => ({
    prepare: (page) =>
      page.addInitScript((how) => {
        const shared: string[] = [];
        Object.assign(window, { sharedFiles: shared });
        Object.assign(navigator, {
          canShare: () => true,
          share: ({ files }: { files: File[] }) => {
            shared.push(...files.map((file) => file.name));
            if (how === 'record') return Promise.resolve();
            return Promise.reject(
              new DOMException(
                'no',
                how === 'abort' ? 'AbortError' : 'DataError',
              ),
            );
          },
        });
      }, share),
  });

  test('"Save images" opens the share sheet in the tap itself', async ({
    openApp,
  }) => {
    const app = await openApp('candidate', shareStub('record'));
    await twoSheets(app);
    const dialog = await allSheets(app);
    const button = app.button('Save 2 images', dialog);
    await expect(button).toBeEnabled();
    const count = await button.evaluate((element) => {
      (element as HTMLButtonElement).click();
      return (window as unknown as { sharedFiles: string[] }).sharedFiles
        .length;
    });
    expect(count).toBe(2);
  });

  test('closing the share sheet is silent, another failure says so', async ({
    openApp,
  }) => {
    for (const how of ['abort', 'fail'] as const) {
      const app = await openApp('candidate', shareStub(how));
      await twoSheets(app);
      await app.waitForNoMessage();
      const dialog = await allSheets(app);
      await app.button('Save 2 images', dialog).click();
      if (how === 'fail')
        await expect(app.toast()).toContainText(
          "Couldn't open the share sheet",
        );
      else expect(await showsMessage(app)).toBe(false);
    }
  });

  test('a new round of preparing stops the old one', async ({ openApp }) => {
    const app = await openApp('candidate', {
      prepare: (page) =>
        page.addInitScript(() => {
          Object.assign(navigator, { canShare: () => true });
          const held: (() => void)[] = [];
          Object.assign(window, { heldFiles: held });
          // oxlint-disable-next-line typescript/unbound-method -- called with .call below
          const toBlob = HTMLCanvasElement.prototype.toBlob;
          HTMLCanvasElement.prototype.toBlob = function (done, type, quality) {
            // Only files of the export size are held, not the photos as they are added.
            if (this.width !== 1200 || this.height !== 1800)
              return toBlob.call(this, done, type, quality);
            held.push(() => toBlob.call(this, done, type, quality));
          };
        }),
    });
    await twoSheets(app);
    const held = () =>
      app.page.evaluate(
        () => (window as unknown as { heldFiles: unknown[] }).heldFiles.length,
      );
    const release = (index: number) =>
      app.page.evaluate(
        (at) =>
          (window as unknown as { heldFiles: (() => void)[] }).heldFiles.splice(
            at,
            1,
          )[0](),
        index,
      );
    const dialog = await allSheets(app);
    await expect.poll(held).toBe(1);
    const button = dialog.getByRole('button', { name: /^(Preparing|Save \d)/ });
    await app.chooseExportOptions({ format: 'PNG' });
    await expect.poll(held).toBe(2);
    // Lets the first round finish all it asks for, while the second one waits.
    await release(0);
    for (let turn = 0; turn < 5; turn++) {
      await app.page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => resolve()),
          ),
      );
      if ((await held()) > 1) await release(1);
    }
    await expect(button).toBeDisabled();
    await release(0);
    await expect.poll(held).toBe(1);
    await release(0);
    await expect(button).toBeEnabled();
  });

  test('a photo with only a preview is empty in the export', async ({
    openApp,
    serverOrigin,
  }) => {
    const { url } = targetFor('candidate', serverOrigin);
    const app = await openApp('candidate', {
      prepare: (page) => seedStorage(page, url, LEGACY_PROJECT),
    });
    const image = await app.exportImage();
    const sheet = (await app.canvas().boundingBox())!;
    const cell = await app.cellBox(2);
    const at = pixelAt(
      image,
      (cell.x + cell.width / 2 - sheet.x) / sheet.width,
      (cell.y + cell.height / 2 - sheet.y) / sheet.height,
    );
    // The background of the old project.
    expect(at).toEqual([243, 239, 230]);
  });

  test('the color test sheet follows an edited Brother template', async ({
    openApp,
  }) => {
    const colorSheet = async (app: InlayApp) => {
      await app.page.clock.setFixedTime(FIXED_TIME);
      await app.addPhotos([LANDSCAPE]);
      await app.openTab('Adjust');
      await app.chooseTool('Contrast');
      await app.pressOnSlider('Shift+ArrowRight', 3);
      await openTemplates(app);
      await chooseTemplateAction(
        app,
        'Brother Glossy',
        'Update from this sheet',
      );
      await app.closeDialog('Templates');
      const dialog = await app.openExport();
      return app.imageFromViewer(() =>
        app.button(/^Color test sheet/, dialog).click(),
      );
    };
    const reference = await openApp('reference');
    const app = await openApp();
    // The sheet is a JPEG, and both pages print the same fixed date on it.
    const expected = await colorSheet(reference);
    expect((await colorSheet(app)).equals(expected)).toBe(true);
  });

  test('the edge warning has its own color in dark mode', async ({
    openApp,
  }) => {
    const warningColor = async (app: InlayApp) => {
      await app.addPhotos([LANDSCAPE]);
      await app.setBorderless(true);
      const dialog = await app.openExport();
      await app.button(/^Edge allowance/, dialog).click();
      const edges = app.dialog('Edge allowance');
      await edges.getByRole('spinbutton', { name: 'Left' }).press('End');
      return edges
        .getByText(/the print was scaled/)
        .evaluate((element) => getComputedStyle(element).color);
    };
    const reference = await openApp('reference', { colorScheme: 'dark' });
    const app = await openApp('candidate', { colorScheme: 'dark' });
    expect(await warningColor(app)).toBe(await warningColor(reference));
  });
});
