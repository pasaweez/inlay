import { expect } from '@playwright/test';
import { manyPhotos } from './flows.ts';
import { decodePng, pixelAt, readJpegInfo } from './images.ts';
import type { InlayApp } from './inlay-app.ts';
import { PNG } from 'pngjs';
import {
  FOUR_PHOTOS,
  LANDSCAPE,
  NOT_AN_IMAGE,
  PORTRAIT,
  syntheticPhoto,
} from './photos.ts';
import { dumpStorage } from './storage.ts';
import { importTemplates, openTemplates, useTemplate } from './templates.ts';
import { PHONE, type OpenOptions } from './test.ts';
import { readZipEntries } from './zip.ts';

export interface KnownBug {
  id: string;
  title: string;
  /** Passes while the old app still has the bug. */
  show(openOld: (options?: OpenOptions) => Promise<InlayApp>): Promise<void>;
}

const filledCells = async (app: InlayApp) =>
  (await app.cells()).filter((cell) => cell.photoNumber !== null).length;

// These bugs need a page without the stand-in for the Claude download feature.
const outsideClaude: OpenOptions = {
  prepare: (page) =>
    page.addInitScript(() => Object.assign(window, { claude: undefined })),
};

export const knownBugs: KnownBug[] = [
  {
    id: 'save-outside-claude',
    title: 'no Save button downloads anything outside Claude',
    async show(openOld) {
      const app = await openOld(outsideClaude);
      let downloads = 0;
      app.page.on('download', () => downloads++);
      await app.addPhotos([LANDSCAPE]);
      const dialog = await app.openExport();
      await app.button('Save file', dialog).click();
      await expect(app.toast()).toHaveText(
        "Can't save files from this page. Use Open image.",
      );
      await app.closeDialog('Export');
      await openTemplates(app);
      await app.button('Export', app.dialog('Templates')).click();
      await expect(app.toast()).toContainText(
        "Can't save files from this page.",
      );
      expect(downloads).toBe(0);
    },
  },
  {
    id: 'blank-save',
    title: 'Save file writes a blank image when the current sheet is empty',
    async show(openOld) {
      const app = await openOld();
      await app.addPhotos([LANDSCAPE]);
      await app.chooseMenuItem('Add sheet');
      const dialog = await app.openExport();
      await app.chooseExportOptions({ format: 'PNG' });
      const saved = await app.captureSavedFile(() =>
        app.button('Save file', dialog).click(),
      );
      expect(decodePng(saved.bytes).data.every((value) => value === 255)).toBe(
        true,
      );
    },
  },
  {
    id: 'ruler-steps-other-papers',
    title: 'the + button of Margin sticks on paper other than 4×6 portrait',
    async show(openOld) {
      const app = await openOld();
      await app.choosePaper('8×10 in');
      await app.openTab('Frame');
      await app.chooseTool('Margin');
      await app.button('Type a value').click();
      await app.page.keyboard.type('0');
      await app.page.keyboard.press('Enter');
      for (let press = 0; press < 8; press++)
        await app.button('Increase').click();
      await expect(app.button('Margin')).toContainText('0.4 mm');
    },
  },
  {
    id: 'photos-tab-selection',
    title: 'the Photos tab cannot replace the photo of a full sheet',
    async show(openOld) {
      const app = await openOld();
      await app.addPhotos(FOUR_PHOTOS);
      await app.clickCell(0);
      await app.openTab('Photos');
      await app.button('Place portrait.png').click();
      await expect(app.toast()).toHaveText('Select a cell first.');
    },
  },
  {
    id: 'offline',
    title: 'the page cannot be opened again without a network',
    async show(openOld) {
      const app = await openOld();
      await app.page.context().setOffline(true);
      await expect(app.page.reload()).rejects.toThrow();
    },
  },
  {
    id: 'silent-photo-save-failure',
    title: 'a photo that cannot be stored is lost with no message',
    async show(openOld) {
      const app = await openOld({
        prepare: (page) =>
          page.addInitScript(() => {
            // oxlint-disable-next-line typescript/unbound-method -- called with .call below
            const put = IDBObjectStore.prototype.put;
            IDBObjectStore.prototype.put = function (
              value: unknown,
              key?: IDBValidKey,
            ) {
              if (this.name === 'img')
                throw new DOMException('full', 'QuotaExceededError');
              return put.call(this, value, key);
            };
          }),
      });
      await app.addPhotos([LANDSCAPE]);
      expect(await app.read('isShowingToastOrProgress')).toBe(false);
      await app.waitUntilSaved();
      await app.reload();
      expect(await filledCells(app)).toBe(0);
    },
  },
  {
    id: 'two-tabs-overwrite',
    title: 'a second tab overwrites the work of the first',
    async show(openOld) {
      const first = await openOld();
      await first.waitUntilSaved();
      const page = await first.page.context().newPage();
      await first.target.adapter.prepare(page);
      await page.goto(first.target.url);
      await first.addPhotos(FOUR_PHOTOS);
      await first.waitUntilSaved();
      await page.getByRole('button', { name: /, 5×7 in$/ }).click();
      await page.waitForTimeout(800);
      await first.reload();
      expect(await filledCells(first)).toBe(0);
    },
  },
  {
    id: 'template-script-injection',
    title: 'an imported template can run a script through its background color',
    async show(openOld) {
      // A second copy of the color reaches the page in capitals, which is not valid script and throws.
      const app = await openOld({ allowPageErrors: true });
      const background = '"><img src=nope onerror="window.injected=true">';
      await openTemplates(app);
      await importTemplates(
        app,
        JSON.stringify([
          { name: 'Bad', layoutId: 'g4', style: { m: {}, bg: background } },
        ]),
      );
      await useTemplate(app, 'Bad');
      await app.openTab('Frame');
      await app.chooseTool('Background');
      await app.page.waitForFunction(
        () => (window as unknown as { injected?: boolean }).injected === true,
      );
    },
  },
  {
    id: 'reload-while-adding',
    title: 'a reload while photos load leaves them off the sheet',
    async show(openOld) {
      const app = await openOld({
        // The third photo never finishes decoding, so the reload always lands in the middle.
        prepare: (page) =>
          page.addInitScript(() => {
            // oxlint-disable-next-line typescript/unbound-method -- called with .call below
            const decode = HTMLImageElement.prototype.decode;
            let photos = 0;
            HTMLImageElement.prototype.decode = function () {
              return this.src.startsWith('blob:') && ++photos === 3
                ? new Promise<void>(() => {})
                : decode.call(this);
            };
          }),
      });
      await app.waitUntilSaved();
      await app.openTab('Photos');
      await app.chooseFiles(app.addPhotosKey(), FOUR_PHOTOS);
      await expect
        .poll(
          async () => Object.keys((await dumpStorage(app.page)).images).length,
        )
        .toBe(2);
      await app.reload();
      expect(await filledCells(app)).toBe(0);
      expect(await app.read('readPhotos')).toHaveLength(2);
    },
  },
  {
    id: 'edit-lost-before-reload',
    title: 'an edit just before a reload is lost',
    async show(openOld) {
      const app = await openOld();
      await app.waitUntilSaved();
      await Promise.all([
        app.page.waitForEvent('load'),
        app.page.evaluate(() => {
          document.querySelector<HTMLElement>('[data-size="5x7"]')!.click();
          location.reload();
        }),
      ]);
      await expect.poll(() => app.read('isReady')).toBe(true);
      expect((await app.project()).sheetStyle.paperSizeId).toBe('4x6in');
    },
  },
  {
    id: 'bad-replace-empties-cell',
    title: 'Replace with an unreadable file removes the old photo',
    async show(openOld) {
      const app = await openOld();
      await app.addPhotos([LANDSCAPE]);
      await app.clickCell(0);
      await app.button('More').click();
      await app.chooseFiles(
        app.page.getByRole('menuitem', { name: 'Replace photo' }),
        [NOT_AN_IMAGE],
      );
      await expect(app.toast()).toHaveText("Couldn't open corrupt.jpg.");
      expect(await filledCells(app)).toBe(0);
    },
  },
  {
    id: 'fewer-cells-drop-photos',
    title: 'a layout with fewer cells drops photos with no message',
    async show(openOld) {
      const app = await openOld();
      await app.addPhotos(FOUR_PHOTOS);
      await app.chooseLayout('Single');
      await app.chooseLayout('Grid of 4');
      expect(await filledCells(app)).toBe(1);
      expect(await app.read('isShowingToastOrProgress')).toBe(false);
    },
  },
  {
    id: 'transparent-png-black',
    title: 'a transparent PNG turns black',
    async show(openOld) {
      const app = await openOld();
      const clear = syntheticPhoto('clear.png', 800, 800);
      const image = PNG.sync.read(clear.buffer);
      image.data.fill(0);
      await app.addPhotos([{ ...clear, buffer: PNG.sync.write(image) }]);
      expect(pixelAt(await app.exportImage(), 0.25, 0.25)).toEqual([0, 0, 0]);
    },
  },
  {
    id: 'stored-photo-size',
    title: 'the stored size of some photos is a few pixels wrong',
    async show(openOld) {
      const app = await openOld();
      await app.addPhotos([syntheticPhoto('odd.png', 3000, 1333)]);
      expect(await app.read('readPhotos')).toEqual([
        { fileName: 'odd.png', sizePhotoPx: { width: 2999, height: 1333 } },
      ]);
    },
  },
  {
    id: 'story-density',
    title: 'Story claims 300 dpi but is 254 dpi',
    async show(openOld) {
      const app = await openOld();
      await app.addPhotos([PORTRAIT]);
      await app.choosePaper('Story');
      expect(
        readJpegInfo(await app.exportImage({ format: 'JPG' })).dpi,
      ).toEqual([300, 300]);
    },
  },
  {
    id: 'png-without-density',
    title: 'a PNG export has no density',
    async show(openOld) {
      const app = await openOld();
      await app.addPhotos([PORTRAIT]);
      expect((await app.exportImage({ format: 'PNG' })).includes('pHYs')).toBe(
        false,
      );
    },
  },
  {
    id: 'removed-photos-stay',
    title: 'a removed photo stays in storage',
    async show(openOld) {
      const app = await openOld();
      await app.addPhotos([LANDSCAPE]);
      await app.clickCell(0);
      await app.chooseMenuItem('Remove photo');
      await app.waitUntilSaved();
      expect(Object.keys((await dumpStorage(app.page)).images)).toHaveLength(1);
    },
  },
  {
    id: 'file-numbers-skip-empty-sheets',
    title: 'ZIP names number the filled sheets, not the sheets',
    async show(openOld) {
      const app = await openOld();
      await app.chooseMenuItem('Add sheet');
      await app.addPhotos(manyPhotos(1));
      await app.chooseMenuItem('Add sheet');
      await app.addPhotos(manyPhotos(1));
      const dialog = await app.openExport();
      await app.button('All sheets', dialog).click();
      const zip = await app.captureSavedFile(() =>
        app.button('Download all as ZIP', dialog).click(),
      );
      expect(readZipEntries(zip.bytes).map((entry) => entry.name)).toEqual([
        'inlay-01.jpg',
        'inlay-02.jpg',
      ]);
    },
  },
  {
    id: 'story-size-hidden',
    title: 'the Story size is scrolled out of view',
    async show(openOld) {
      const app = await openOld();
      await expect(app.button(/, Story$/)).not.toBeInViewport({ ratio: 0.9 });
    },
  },
  {
    id: 'fold-button-name-after-reload',
    title: 'after a reload with hidden tools the button still says Hide tools',
    async show(openOld) {
      const app = await openOld({ viewport: PHONE });
      await app.button('Hide tools').click();
      await app.reload();
      await expect(app.button('Hide tools')).toHaveAttribute(
        'aria-expanded',
        'true',
      );
      await expect(app.button('Single')).toBeHidden();
    },
  },
  {
    id: 'focus-view-unreachable',
    title: 'no control opens the focus view',
    async show(openOld) {
      const app = await openOld();
      await expect(app.page.locator('[data-t=focus], #tabs .vb')).toHaveCount(
        0,
      );
    },
  },
];
