import {
  editHeavily,
  LAYOUT_CELL_COUNTS,
  manyPhotos,
  PAPERS,
  zoomCell,
} from '../harness/flows.ts';
import { expectSamePixels } from '../harness/images.ts';
import type { InlayApp } from '../harness/inlay-app.ts';
import { expectParity } from '../harness/known-differences.ts';
import { AppPair } from '../harness/pair.ts';
import {
  FOUR_PHOTOS,
  LANDSCAPE,
  oddRatioPhoto,
  oversizedPhoto,
} from '../harness/photos.ts';
import {
  numberTheIds,
  storageShape,
  storedPhotoCount,
  withoutRandomValues,
} from '../harness/storage-shape.ts';
import { dumpStorage, seedStorage } from '../harness/storage.ts';
import { targetFor } from '../harness/targets.ts';
import {
  chooseTemplateAction,
  exportTemplates,
  importTemplates,
  openTemplates,
  saveTemplate,
  useTemplate,
} from '../harness/templates.ts';
import { expect, PHONE, test } from '../harness/test.ts';

test.describe('reference and candidate export the same @cross-browser', () => {
  test('all 15 layouts with every cell filled', async ({
    openApp,
  }, testInfo) => {
    const pair = await AppPair.open(openApp, testInfo);
    await pair.both(async (app) => {
      await app.chooseLayout('Contact sheet');
      await app.addPhotos(manyPhotos(16));
    });
    for (const [name] of LAYOUT_CELL_COUNTS) {
      await pair.both((app) => app.chooseLayout(name));
      await pair.expectSameProject(name);
      await pair.expectSameExport(name);
    }
  });

  test('all papers, both ways', async ({ openApp }, testInfo) => {
    const pair = await AppPair.open(openApp, testInfo);
    await pair.both((app) => app.addPhotos(FOUR_PHOTOS));
    for (const paper of PAPERS)
      for (const orientation of paper.widthMm === paper.heightMm
        ? [undefined]
        : (['Landscape', 'Portrait'] as const)) {
        await pair.both((app) => app.choosePaper(paper.name, orientation));
        await pair.expectSameExport(`${paper.name}-${orientation ?? 'square'}`);
      }
  });

  test('an edit that uses frame, six adjustments, zoom, turn, flip, fit, and drag', async ({
    openApp,
  }, testInfo) => {
    const pair = await AppPair.open(openApp, testInfo);
    await pair.expectSameCanvasSize();
    await pair.both(editHeavily);
    await pair.expectSameProject('after the edit');
    await pair.expectSameExport('png');
    await pair.expectSameExport('jpg', { format: 'JPG' });
    await pair.expectSameExport('double', { format: 'PNG', doubleSize: true });
    for (let step = 1; step <= 12; step++) {
      await pair.both((app) => app.button('Undo').click());
      await pair.expectSameProject(`undo ${step}`);
    }
    await pair.expectSameExport('after undo');
  });

  test('drags near the snap points', async ({ openApp }, testInfo) => {
    const pair = await AppPair.open(openApp, testInfo);
    await pair.both(async (app) => {
      await app.addPhotos(FOUR_PHOTOS);
      await zoomCell(app, 1);
    });
    await pair.expectSameCanvasSize();
    // Around the center, the edges, and the one-sixth point.
    const moves: [number, number][] = [
      [5, 5],
      [7, 7],
      [40, 30],
      [-33, -55],
      [600, 0],
      [0, -600],
      [-38, 58],
    ];
    for (const [x, y] of moves) {
      await pair.both(async (app) => {
        await app.button('Center').first().click();
        await app.dragCell(1, x, y);
        await app.settleEdit();
      });
      await pair.expectSameProject(`drag ${x},${y}`);
    }
  });

  // The old app changes a photo's place while it draws. Each step here depends on that.
  test('a photo at the edge through margin, layout, paper, and undo', async ({
    openApp,
  }, testInfo) => {
    const pair = await AppPair.open(openApp, testInfo);
    await pair.both(async (app) => {
      await app.addPhotos([LANDSCAPE]);
      await app.clickCell(0);
      await app.chooseTool('Align');
      await app.button('Left').click();
      await app.finishCellEditing();
    });
    const steps: [string, (app: InlayApp) => Promise<unknown>][] = [
      [
        'margin up',
        async (app) => {
          await app.openTab('Frame');
          await app.chooseTool('Margin');
          await app.pressOnSlider('Shift+ArrowRight', 10);
        },
      ],
      ['margin back', async (app) => app.pressOnSlider('Shift+ArrowLeft', 10)],
      ['layout away', (app) => app.chooseLayout('Stacked')],
      ['layout back', (app) => app.chooseLayout('Grid of 4')],
      ['paper away', (app) => app.choosePaper('6×6 in')],
      ['paper back', (app) => app.choosePaper('4×6 in')],
      ...Array.from(
        { length: 6 },
        (_, index): [string, (app: InlayApp) => Promise<unknown>] => [
          `undo ${index + 1}`,
          (app) => app.button('Undo').click(),
        ],
      ),
    ];
    for (const [label, step] of steps) {
      await pair.both(async (app) => {
        await step(app);
        await app.settleEdit();
      });
      await pair.expectSameProject(label);
      await pair.expectSameExport(label);
    }
  });

  test('borderless print with a measured edge allowance', async ({
    openApp,
  }, testInfo) => {
    const pair = await AppPair.open(openApp, testInfo);
    await pair.both(async (app) => {
      await app.addPhotos(FOUR_PHOTOS);
      await app.setBorderless(true);
    });
    await pair.expectSameExport('borderless');
    await pair.both(async (app) => {
      const dialog = await app.openExport();
      await app.button(/^Edge allowance/, dialog).click();
      const edges = app.dialog('Edge allowance');
      await edges.getByRole('spinbutton', { name: 'Top' }).press('End');
      await edges.getByRole('spinbutton', { name: 'Right' }).press('Home');
      await app.button('Save', edges).click();
      await app.closeDialog('Export');
    });
    await pair.expectSameExport('borderless-measured');
    await pair.both((app) => app.choosePaper('4×6 in', 'Landscape'));
    await pair.expectSameExport('borderless-landscape');
  });

  test('the color and edge test sheets', async ({ openApp }, testInfo) => {
    const pair = await AppPair.open(openApp, testInfo);
    const sheets = async (app: InlayApp) => {
      await app.page.clock.setFixedTime(new Date('2026-03-15T10:30:00Z'));
      await app.addPhotos([LANDSCAPE]);
      await app.setBorderless(true);
      const dialog = await app.openExport();
      const color = await app.imageFromViewer(() =>
        app.button(/^Color test sheet/, dialog).click(),
      );
      await app.button(/^Edge allowance/, dialog).click();
      const edges = app.dialog('Edge allowance');
      const edge = await app.imageFromViewer(() =>
        app.button('Open image', edges).click(),
      );
      return { color, edge };
    };
    const reference = await sheets(pair.reference);
    const candidate = await sheets(pair.candidate);
    expectParity(
      'bytes',
      'color test sheet',
      candidate.color.equals(reference.color),
      true,
    );
    expectParity(
      'bytes',
      'edge test sheet',
      candidate.edge.equals(reference.edge),
      true,
    );
  });

  test('photos over the size limit and of an odd ratio', async ({
    openApp,
  }, testInfo) => {
    const pair = await AppPair.open(openApp, testInfo);
    const files = [oversizedPhoto(), oddRatioPhoto()];
    await pair.both(async (app) => {
      await app.chooseLayout('Stacked');
      await app.addPhotos(files);
      await app.waitUntilSaved();
      await expect.poll(() => storedPhotoCount(app.page)).toBe(files.length);
    });
    const sizes = async (app: InlayApp) =>
      (await app.read('readPhotos')).sort((first, second) =>
        first.fileName.localeCompare(second.fileName),
      );
    expectParity(
      'state',
      'photo sizes',
      await sizes(pair.candidate),
      await sizes(pair.reference),
    );
    expectParity(
      'storage',
      'stored photos',
      await storageShape(pair.candidate.page),
      await storageShape(pair.reference.page),
    );
    await pair.expectSameExport('large and odd', { doubleSize: true });
  });

  test('the same edits leave the same storage and template file', async ({
    openApp,
  }, testInfo) => {
    const pair = await AppPair.open(openApp, testInfo);
    const edit = async (app: InlayApp) => {
      await editHeavily(app);
      await app.chooseMenuItem('Add sheet');
      await app.addPhotos([LANDSCAPE]);
      await openTemplates(app);
      await saveTemplate(app, 'Mine');
      await chooseTemplateAction(
        app,
        'A4 contact sheet',
        'Update from this sheet',
      );
      const file = await exportTemplates(app);
      await app.closeDialog('Templates');
      await app.setBorderless(true);
      const dialog = await app.openExport();
      await app.button(/^Edge allowance/, dialog).click();
      await app.button('Save', app.dialog('Edge allowance')).click();
      await app.closeDialog('Export');
      // Only a narrow screen can hide the tools, and that is stored too.
      await app.page.setViewportSize(PHONE);
      await app.button('Hide tools').click();
      await app.waitUntilSaved();
      await expect.poll(() => storedPhotoCount(app.page)).toBe(5);
      const templates = JSON.parse(file.bytes.toString()) as { id?: string }[];
      return {
        fileName: file.fileName,
        templates: withoutRandomValues(
          templates,
          // The built-in templates keep their ids.
          numberTheIds(
            templates.map((t) => (t.id?.startsWith('t') ? t.id : null)),
          ),
        ),
      };
    };
    const reference = await edit(pair.reference);
    const candidate = await edit(pair.candidate);
    expectParity('storage', 'template file', candidate, reference);
    expectParity(
      'storage',
      'everything stored',
      await storageShape(pair.candidate.page),
      await storageShape(pair.reference.page),
    );
  });
});

// Each way: the new app reads what the old one wrote, and the old one reads what the new one writes.
for (const [from, to] of [
  ['reference', 'candidate'],
  ['candidate', 'reference'],
] as const)
  test.describe(`data moves from the ${from} to the ${to}`, () => {
    test(`a saved project and its photos, ${from} to ${to}`, async ({
      openApp,
      serverOrigin,
    }, testInfo) => {
      const source = await openApp(from);
      await editHeavily(source);
      await source.waitUntilSaved();
      await expect.poll(() => storedPhotoCount(source.page)).toBe(4);
      const snapshot = await dumpStorage(source.page);
      const { url } = targetFor(to, serverOrigin);
      const target = await openApp(to, {
        prepare: (page) => seedStorage(page, url, snapshot),
      });
      expectParity(
        'state',
        'moved project',
        await target.project(),
        await source.project(),
      );
      await expectSamePixels(
        testInfo,
        'moved-project',
        await source.exportImage(),
        await target.exportImage(),
      );
    });

    test(`a template file, ${from} to ${to}`, async ({ openApp }, testInfo) => {
      const source = await openApp(from);
      const target = await openApp(to);
      await editHeavily(source);
      await openTemplates(source);
      await saveTemplate(source, 'Carried');
      const file = await exportTemplates(source);
      await source.closeDialog('Templates');
      await openTemplates(target);
      await importTemplates(target, file.bytes);
      await expect(target.toast()).toHaveText('Imported 1 template');
      await target.closeDialog('Templates');
      // Both apps now use the template on the same four photos.
      await target.addPhotos(FOUR_PHOTOS);
      await source.chooseMenuItem('Add sheet');
      await source.addPhotos(FOUR_PHOTOS);
      for (const app of [source, target]) {
        await openTemplates(app);
        await useTemplate(app, 'Carried');
      }
      await expectSamePixels(
        testInfo,
        'template',
        await source.exportImage(),
        await target.exportImage(),
      );
    });
  });
