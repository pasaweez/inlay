import {
  editHeavily,
  LAYOUT_CELL_COUNTS,
  manyPhotos,
  PAPERS,
  zoomCell,
} from '../harness/flows.ts';
import { expectSamePixels } from '../harness/images.ts';
import type { InlayApp } from '../harness/inlay-app.ts';
import { AppPair } from '../harness/pair.ts';
import { FOUR_PHOTOS, LANDSCAPE } from '../harness/photos.ts';
import { dumpStorage, seedStorage } from '../harness/storage.ts';
import { targetFor } from '../harness/targets.ts';
import {
  exportTemplates,
  importTemplates,
  openTemplates,
  saveTemplate,
  useTemplate,
} from '../harness/templates.ts';
import { expect, test } from '../harness/test.ts';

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
    expect
      .soft(candidate.color.equals(reference.color), 'color test sheet bytes')
      .toBe(true);
    expect
      .soft(candidate.edge.equals(reference.edge), 'edge test sheet bytes')
      .toBe(true);
  });
});

test.describe('data moves from the reference to the candidate', () => {
  test('a saved project and its photos', async ({
    openApp,
    serverOrigin,
  }, testInfo) => {
    const reference = await openApp('reference');
    await editHeavily(reference);
    await reference.waitUntilSaved();
    const snapshot = await dumpStorage(reference.page);
    const { url } = targetFor('candidate', serverOrigin);
    const candidate = await openApp('candidate', {
      prepare: (page) => seedStorage(page, url, snapshot),
    });
    expect(await candidate.project()).toEqual(await reference.project());
    await expectSamePixels(
      testInfo,
      'moved-project',
      await reference.exportImage(),
      await candidate.exportImage(),
    );
  });

  test('a template file', async ({ openApp }, testInfo) => {
    const pair = await AppPair.open(openApp, testInfo);
    await editHeavily(pair.reference);
    await openTemplates(pair.reference);
    await saveTemplate(pair.reference, 'Carried');
    const file = await exportTemplates(pair.reference);
    await pair.reference.closeDialog('Templates');
    await openTemplates(pair.candidate);
    await importTemplates(pair.candidate, file.bytes);
    await expect(pair.candidate.toast()).toHaveText('Imported 1 template');
    await pair.candidate.closeDialog('Templates');
    // Both apps now use the template on the same four photos.
    await pair.candidate.addPhotos(FOUR_PHOTOS);
    await pair.reference.chooseMenuItem('Add sheet');
    await pair.reference.addPhotos(FOUR_PHOTOS);
    await pair.both(async (app) => {
      await openTemplates(app);
      await useTemplate(app, 'Carried');
    });
    await pair.expectSameExport('template');
  });
});
