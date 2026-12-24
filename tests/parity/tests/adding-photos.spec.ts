import { boxOf, fileDialogs, pass, undo, withClock } from '../harness/hands.ts';
import type { InlayApp } from '../harness/inlay-app.ts';
import { FOUR_PHOTOS, LANDSCAPE, PORTRAIT } from '../harness/photos.ts';
import { expect, PHONE, test, type OpenOptions } from '../harness/test.ts';

const isFilled = async (app: InlayApp) =>
  (await app.cells()).map((cell) => cell.photoNumber !== null);

// A pressed key is a little smaller, so the boxes may differ by a few pixels.
/** The box of the file input that the browser was asked to open. */
async function openedInputBox(app: InlayApp, tap: () => Promise<unknown>) {
  const [chooser] = await Promise.all([
    app.page.waitForEvent('filechooser'),
    tap(),
  ]);
  const box = await chooser.element().boundingBox();
  return { chooser, box: box! };
}

function expectSameBox(
  actual: { x: number; y: number; width: number; height: number },
  expected: { x: number; y: number; width: number; height: number },
) {
  for (const side of ['x', 'y', 'width', 'height'] as const)
    expect(Math.abs(actual[side] - expected[side]), side).toBeLessThanOrEqual(
      4,
    );
}

/** Holds every photo decode until the test lets one go. */
const heldDecoding: OpenOptions = {
  prepare: (page) =>
    page.addInitScript(() => {
      const held: (() => void)[] = [];
      Object.assign(window, { heldDecodes: held });
      // oxlint-disable-next-line typescript/unbound-method -- called with .call below
      const decode = HTMLImageElement.prototype.decode;
      const wait = () => new Promise<void>((resolve) => held.push(resolve));
      // An app may decode a chosen file either way.
      const bitmap = window.createImageBitmap;
      window.createImageBitmap = (source: unknown, ...rest: []) =>
        source instanceof File
          ? wait().then(() => bitmap(source, ...rest))
          : bitmap(source as Blob, ...rest);
      HTMLImageElement.prototype.decode = function () {
        if (!this.src.startsWith('blob:')) return decode.call(this);
        return wait().then(() => decode.call(this));
      };
    }),
};

const releaseOneDecode = async (app: InlayApp) => {
  await expect
    .poll(() =>
      app.page.evaluate(
        () =>
          (window as unknown as { heldDecodes: unknown[] }).heldDecodes.length,
      ),
    )
    .toBeGreaterThan(0);
  await app.page.evaluate(() =>
    (
      window as unknown as { heldDecodes: (() => void)[] }
    ).heldDecodes.shift()!(),
  );
};

/** The color of the preview a little inside the top left corner of a cell. */
async function cornerColor(app: InlayApp, index: number) {
  const cell = await app.cellBox(index);
  const sheet = await boxOf(app.canvas());
  return app.canvas().evaluate(
    (element, point) => {
      const canvas = element as HTMLCanvasElement;
      const data = canvas
        .getContext('2d')!
        .getImageData(
          point.x * canvas.width,
          point.y * canvas.height,
          1,
          1,
        ).data;
      return Array.from(data.slice(0, 3), (level) => level > 160);
    },
    {
      x: (cell.x + cell.width * 0.1 - sheet.x) / sheet.width,
      y: (cell.y + cell.height * 0.1 - sheet.y) / sheet.height,
    },
  );
}
const RED = [true, false, false];

test.describe('where the file dialog comes from', () => {
  test('a real input lies over "Add photos" and over each empty cell', async ({
    openApp,
  }) => {
    const app = await openApp('candidate', { viewport: PHONE });
    const stageKey = app.page
      .locator('button')
      .filter({ hasText: 'Add photos' })
      .first();
    const input = app.page.locator('input[aria-label="Add photos"]');
    expectSameBox(await boxOf(input), await boxOf(stageKey));
    for (const index of [1, 2, 3])
      expectSameBox(
        await boxOf(
          app.page.getByLabel(`Add photos to cell ${index + 1}`, {
            exact: true,
          }),
        ),
        await app.cellBox(index),
      );
  });

  test('the hidden input moves to the tapped button or cell first', async ({
    openApp,
  }) => {
    const app = await openApp('candidate', { viewport: PHONE });
    await app.openTab('Photos');
    const key = app.addPhotosKey();
    const fromKey = await openedInputBox(app, () => key.click());
    expectSameBox(fromKey.box, await boxOf(key));
    await fromKey.chooser.setFiles([LANDSCAPE]);
    await app.waitUntilIdle();

    await app.openTab('Layout');
    await app.clickCell(0);
    const fromCell = await openedInputBox(app, () => app.clickCell(2));
    expectSameBox(fromCell.box, await app.cellBox(2));
  });

  test('the cell inputs go away in photo editing and in swap mode', async ({
    openApp,
  }) => {
    const app = await openApp();
    await app.addPhotos([LANDSCAPE]);
    const inputs = app.page.getByLabel(/^Add photos to cell /);
    await expect(inputs).toHaveCount(3);
    await app.clickCell(0);
    await expect(inputs).toHaveCount(0);
    await app.chooseTool('Swap');
    await expect(inputs).toHaveCount(0);
    await app.finishCellEditing();
    await expect(inputs).toHaveCount(3);
  });

  test('one tap on "Add photos" opens one dialog, and the same file works twice', async ({
    openApp,
  }) => {
    const app = await openApp();
    const dialogs = fileDialogs(app.page);
    // The browser shows one dialog at a time, so a second request is counted by its click.
    await app.page.evaluate(() => {
      const clicks: EventTarget[] = [];
      Object.assign(window, { fileInputClicks: clicks });
      addEventListener(
        'click',
        (event) => {
          const target = event.target as HTMLInputElement;
          if (target.type === 'file') clicks.push(target);
        },
        true,
      );
    });
    await app.chooseFiles(app.page.locator('input[aria-label="Add photos"]'), [
      LANDSCAPE,
    ]);
    expect(await dialogs()).toBe(1);
    expect(
      await app.page.evaluate(
        () =>
          (window as unknown as { fileInputClicks: unknown[] }).fileInputClicks
            .length,
      ),
    ).toBe(1);
    await app.waitUntilIdle();
    await app.openTab('Photos');
    await app.chooseFiles(app.addPhotosKey(), [PORTRAIT]);
    // A real browser reports no change for the file the input still holds, so it must be empty.
    // Test files always report one, which is why the value is read instead.
    const [again] = await Promise.all([
      app.page.waitForEvent('filechooser'),
      app.addPhotosKey().click(),
    ]);
    expect(await again.element().inputValue()).toBe('');
    await again.setFiles([PORTRAIT]);
    await app.waitUntilIdle();
    expect(await app.read('readPhotos')).toHaveLength(3);
  });
});

test.describe('while photos load', () => {
  test('cells are taken at once, a counter runs, and one Undo removes them all', async ({
    openApp,
  }) => {
    const app = await openApp('candidate', heldDecoding);
    await app.openTab('Photos');
    await app.chooseFiles(app.addPhotosKey(), FOUR_PHOTOS);
    expect(await isFilled(app)).toEqual([true, true, true, true]);
    expect(await app.read('isBusy')).toBe(true);
    await expect(app.page.getByText('Adding 1 of 4')).toBeVisible();
    await releaseOneDecode(app);
    await expect(app.page.getByText('Adding 2 of 4')).toBeVisible();
    // The Photos tab shows none of them before the last one.
    await expect(app.button(/^Place /)).toHaveCount(0);
    for (let photo = 1; photo < 4; photo++) await releaseOneDecode(app);
    await app.waitUntilIdle();
    await expect(app.button(/^Place /)).toHaveCount(4);
    await app.waitForNoMessage();
    await undo(app);
    expect(await isFilled(app)).toEqual([false, false, false, false]);
  });

  test('the loading light moves even with reduced motion', async ({
    openApp,
  }) => {
    const app = await openApp('candidate', withClock(heldDecoding));
    await app.openTab('Photos');
    await app.chooseFiles(app.addPhotosKey(), [LANDSCAPE]);
    await pass(app, 100);
    const first = await app.previewPixels();
    await pass(app, 300);
    expect(await app.previewPixels()).not.toBe(first);
  });

  test('a file that is not an image is skipped with no message, one with no type is tried', async ({
    openApp,
  }) => {
    const app = await openApp();
    const toast = async () => app.read('isShowingToastOrProgress');
    await app.page.locator('input[aria-label="Add photos"]').setInputFiles([
      {
        name: 'notes.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF'),
      },
      LANDSCAPE,
    ]);
    await app.waitUntilIdle();
    expect(await isFilled(app)).toEqual([true, false, false, false]);
    expect(await toast()).toBe(false);
    await app.openTab('Photos');
    await app.page
      .getByLabel('Add photos to cell 2', { exact: true })
      .evaluate((input, base64) => {
        const bytes = Uint8Array.from(atob(base64), (character) =>
          character.charCodeAt(0),
        );
        const data = new DataTransfer();
        data.items.add(new File([bytes], 'no-type'));
        (input as HTMLInputElement).files = data.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }, PORTRAIT.buffer.toString('base64'));
    await app.waitUntilIdle();
    expect(
      (await app.read('readPhotos')).map((photo) => photo.fileName),
    ).toEqual(['landscape.png', 'no-type']);
  });
});

test.describe('decoding for the screen', () => {
  const bitmaps = (mode: 'never' | 'fail'): OpenOptions => ({
    prepare: (page) =>
      page.addInitScript((how) => {
        window.createImageBitmap = () =>
          how === 'never'
            ? new Promise<ImageBitmap>(() => {})
            : Promise.reject(new Error('not supported'));
      }, mode),
  });

  test('the thumbnail is drawn until the photo is decoded', async ({
    openApp,
  }) => {
    const app = await openApp('candidate', bitmaps('never'));
    await app.addPhotos([PORTRAIT]);
    await expect.poll(() => cornerColor(app, 0)).toEqual(RED);
  });

  test('without createImageBitmap the photo still shows and exports', async ({
    openApp,
  }) => {
    const reference = await openApp('reference');
    const app = await openApp('candidate', bitmaps('fail'));
    for (const each of [reference, app]) await each.addPhotos([PORTRAIT]);
    await expect.poll(() => cornerColor(app, 0)).toEqual(RED);
    expect((await app.exportImage()).length).toBeGreaterThan(
      (await reference.exportImage()).length / 2,
    );
  });
});

test.describe('start', () => {
  test('the strip shows the photos after a reload, though thumbnails come late', async ({
    openApp,
  }) => {
    const app = await openApp('candidate', {
      prepare: (page) =>
        page.addInitScript(() => {
          const own = Object.getOwnPropertyDescriptor(
            HTMLImageElement.prototype,
            'src',
          )!;
          // Later than the strip is drawn by itself.
          Object.defineProperty(HTMLImageElement.prototype, 'src', {
            ...own,
            set(this: HTMLImageElement, value: string) {
              if (value.startsWith('data:image/jpeg'))
                setTimeout(() => own.set!.call(this, value), 600);
              else own.set!.call(this, value);
            },
          });
        }),
    });
    await app.addPhotos([PORTRAIT]);
    await app.chooseMenuItem('Add sheet');
    await app.waitUntilSaved();
    await app.reload();
    await expect
      .poll(() =>
        app
          .button('Sheet 1 of 2')
          .locator('canvas')
          .evaluate((element) => {
            const canvas = element as HTMLCanvasElement;
            const [red, green] = canvas
              .getContext('2d')!
              .getImageData(
                canvas.width * 0.12,
                canvas.height * 0.08,
                1,
                1,
              ).data;
            return red > 160 && green < 100;
          }),
      )
      .toBe(true);
  });

  test('an empty project shows while the saved one loads', async ({
    openApp,
  }) => {
    const app = await openApp('candidate', {
      prepare: (page) =>
        page.addInitScript(() => {
          if (!sessionStorage.getItem('holdStorage')) return;
          const gate = new Promise<void>((resolve) =>
            Object.assign(window, { releaseStorage: resolve }),
          );
          const own = Object.getOwnPropertyDescriptor(
            IDBRequest.prototype,
            'onsuccess',
          )!;
          Object.defineProperty(IDBOpenDBRequest.prototype, 'onsuccess', {
            set(this: IDBOpenDBRequest, handler: (event: Event) => void) {
              own.set!.call(this, (event: Event) =>
                gate.then(() => handler.call(this, event)),
              );
            },
          });
        }),
    });
    await app.addPhotos([LANDSCAPE]);
    await app.waitUntilSaved();
    await app.page.evaluate(() => sessionStorage.setItem('holdStorage', '1'));
    await app.page.reload();
    await expect(app.button('Grid of 4')).toBeVisible();
    await expect(
      app.page.getByRole('tab', { name: 'Layout', exact: true }),
    ).toBeVisible();
    await app.page.evaluate(() =>
      (window as unknown as { releaseStorage: () => void }).releaseStorage(),
    );
    await expect.poll(async () => isFilled(app)).toContain(true);
  });
});
