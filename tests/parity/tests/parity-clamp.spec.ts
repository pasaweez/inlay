// The old app clamps a photo's offset while it draws, so the final offset depends on every rect the photo
// is drawn into: the moving rects of a layout change, and the small canvases of the sheet strip.
import type { Page } from '@playwright/test';
import { zoomCell } from '../harness/flows.ts';
import type { InlayApp } from '../harness/inlay-app.ts';
import { AppPair } from '../harness/pair.ts';
import { LANDSCAPE, FOUR_PHOTOS } from '../harness/photos.ts';
import { openTemplates, useTemplate } from '../harness/templates.ts';
import { expect, test } from '../harness/test.ts';

const START = new Date('2026-03-15T10:00:00Z');
const PAUSE = new Date('2026-03-15T11:00:00Z');

const controlledClock = {
  prepare: (page: Page) => page.clock.install({ time: START }),
};

async function alignTopLeft(app: InlayApp) {
  await app.chooseTool('Align');
  await app.button('Top left').click();
  await app.settleEdit();
  await app.finishCellEditing();
}

interface MovingCase {
  title: string;
  cellIndex: number;
  layout: string;
  prepare(app: InlayApp): Promise<void>;
}

const MOVING_CASES: MovingCase[] = [
  {
    title: '4×6 borderless with Fill',
    cellIndex: 0,
    layout: 'Grid of 6',
    async prepare(app) {
      await app.addPhotos(FOUR_PHOTOS);
      // The built-in template has no margin, so cells reach the sheet edge and into the print bleed.
      await openTemplates(app);
      await useTemplate(app, 'Brother Glossy');
      await app.waitForNoMessage();
      await zoomCell(app, 0, 2);
      await alignTopLeft(app);
    },
  },
  {
    title: '4×6 with Fit and zoom above 1',
    cellIndex: 1,
    layout: 'Side by side',
    async prepare(app) {
      await app.addPhotos(FOUR_PHOTOS);
      await app.clickCell(1);
      await app.chooseFitTool();
      await app.button('Fit the whole photo').click();
      await app.chooseTool('Zoom');
      await app.pressOnSlider('Shift+ArrowRight', 5);
      await alignTopLeft(app);
    },
  },
];

/** Changes the layout and plays the whole move frame by frame on a stopped clock. */
async function changeLayoutFrameByFrame(app: InlayApp, layout: string) {
  await app.openTab('Layout');
  await app.waitForQuietPage();
  await app.page.clock.pauseAt(PAUSE);
  await app.button(layout).click();
  await app.page.clock.runFor(1000);
  await app.page.clock.resume();
}

const offsetOf = async (app: InlayApp, cellIndex: number) => {
  const cell = await app.cell(cellIndex);
  return [cell.offsetXCellFraction, cell.offsetYCellFraction];
};

test.describe('a photo that moves to a new layout @cross-browser', () => {
  for (const moving of MOVING_CASES)
    test(`${moving.title}, with motion on`, async ({ openApp }, testInfo) => {
      const pair = await AppPair.open(openApp, testInfo, {
        motion: 'no-preference',
        ...controlledClock,
      });
      await pair.both((app) => moving.prepare(app));
      expect(await canvasPixels(pair.candidate)).toEqual(
        await canvasPixels(pair.reference),
      );
      await pair.expectSameProject('before the change');
      const offsetBefore = await offsetOf(pair.reference, moving.cellIndex);

      await pair.both((app) => changeLayoutFrameByFrame(app, moving.layout));
      await pair.expectSameProject('after the move');
      await pair.expectSameExport('after the move');

      // Without this difference the case would not reach the moving rects at all.
      const still = await openApp('reference', controlledClock);
      await moving.prepare(still);
      await still.chooseLayout(moving.layout);
      await still.exportImage();
      expect(await offsetOf(pair.reference, moving.cellIndex)).not.toEqual(
        await offsetOf(still, moving.cellIndex),
      );

      await pair.both((app) => app.button('Undo').click());
      await pair.expectSameProject('after undo');
      await pair.expectSameExport('after undo');
      // The layout change was stored before the clamp, so Undo gives the old place back.
      expect(await offsetOf(pair.reference, moving.cellIndex)).toEqual(
        offsetBefore,
      );
    });
});

interface StripPaper {
  name: string;
  orientation?: 'Portrait' | 'Landscape';
}

const canvasPixels = (app: InlayApp) =>
  app.canvas().evaluate((canvas) => ({
    widthCanvasPx: (canvas as HTMLCanvasElement).width,
    heightCanvasPx: (canvas as HTMLCanvasElement).height,
    devicePixelRatio,
  }));

/** One zoomed photo pushed to its limit on the first sheet, with or without a second sheet. */
async function pushToLimit(
  app: InlayApp,
  paper: StripPaper,
  sheetCount: 1 | 2,
) {
  await app.choosePaper(paper.name, paper.orientation);
  await app.addPhotos([LANDSCAPE]);
  if (sheetCount === 2) {
    await app.chooseMenuItem('Add sheet');
    await app.clickSheetButton('Sheet 1 of 2');
  }
  await zoomCell(app, 0, 2);
  await alignTopLeft(app);
  await app.waitForQuietPage();
}

/** The strip rounds the height of its own small canvases, and the limit follows that size. */
const stripCanvasPixels = (app: InlayApp) =>
  Promise.all(
    [1, 2].map((sheetNumber) =>
      app
        .button(`Sheet ${sheetNumber} of 2`)
        .locator('canvas')
        .evaluate((canvas) => ({
          widthCanvasPx: (canvas as HTMLCanvasElement).width,
          heightCanvasPx: (canvas as HTMLCanvasElement).height,
        })),
    ),
  );

// The papers whose thumbnail height is not a whole number of pixels.
const STRIP_PAPERS: StripPaper[] = [
  { name: '4×6 in', orientation: 'Landscape' },
  { name: '5×7 in' },
  { name: '6×8 in', orientation: 'Portrait' },
  { name: '8×10 in', orientation: 'Landscape' },
  { name: '210×297 mm' },
  { name: 'Story' },
];

test.describe('the sheet strip clamps too @cross-browser', () => {
  for (const paper of STRIP_PAPERS)
    test(`a photo at its limit on ${paper.name} ${paper.orientation ?? ''} with 2 sheets`, async ({
      openApp,
    }, testInfo) => {
      const pair = await AppPair.open(openApp, testInfo);
      await pair.both((app) => pushToLimit(app, paper, 2));
      // The limit is worked out in canvas pixels, so the CSS size alone would not be enough.
      expect(await canvasPixels(pair.candidate)).toEqual(
        await canvasPixels(pair.reference),
      );
      expect(await stripCanvasPixels(pair.candidate)).toEqual(
        await stripCanvasPixels(pair.reference),
      );
      await pair.expectSameProject('after the strip draws');
      await pair.expectSameExport('after the strip draws');

      // Without this difference the strip would not have moved the photo.
      const single = await openApp('reference');
      await pushToLimit(single, paper, 1);
      expect(await offsetOf(pair.reference, 0)).not.toEqual(
        await offsetOf(single, 0),
      );
    });
});
