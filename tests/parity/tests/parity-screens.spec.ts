import { FOUR_PHOTOS } from '../harness/photos.ts';
import type { InlayApp } from '../harness/inlay-app.ts';
import { expectParity } from '../harness/known-differences.ts';
import { AppPair } from '../harness/pair.ts';
import { screenWalk, scrollEverythingToTheEnd } from '../harness/screens.ts';
import {
  chooseTemplateAction,
  openTemplates,
  saveTemplate,
} from '../harness/templates.ts';
import { DESKTOP, expect, PHONE, test } from '../harness/test.ts';

// The share button is drawn only where the browser can share files, so both apps get the same answer.
const withShareSheet = {
  prepare: (page: import('@playwright/test').Page) =>
    page.addInitScript(() =>
      Object.assign(navigator, { canShare: () => true, share: async () => {} }),
    ),
};

for (const [device, viewport] of [
  ['desktop', DESKTOP],
  ['phone', PHONE],
] as const)
  for (const colorScheme of ['light', 'dark'] as const)
    test(`every screen looks the same: ${device}, ${colorScheme}`, async ({
      openApp,
    }, testInfo) => {
      test.setTimeout(420_000);
      const hasTouch = device === 'phone';
      const pair = await AppPair.open(openApp, testInfo, {
        viewport,
        colorScheme,
        hasTouch,
        ...withShareSheet,
      });
      const compare = screenWalk(pair, testInfo);

      await compare('empty');
      await compare('photos-added', (app) => app.addPhotos(FOUR_PHOTOS));
      await compare('layout-lists-end', scrollEverythingToTheEnd);

      await compare('frame-margin', (app) => app.openTab('Frame'));
      await compare('frame-margin-moved', async (app) => {
        await app.button('Top').click();
        await app.pressOnSlider('ArrowRight', 8);
      });
      await compare('keypad', (app) => app.button('Type a value').click());
      await compare('frame-spacing', async (app) => {
        await app.page.keyboard.press('Escape');
        await app.chooseTool('Spacing');
      });
      await compare('frame-corners', async (app) => {
        await app.chooseTool('Corners');
        await app.pressOnSlider('Shift+ArrowRight', 3);
      });
      await compare('frame-background', async (app) => {
        await app.chooseTool('Background');
        await app.button('Cream').click();
      });

      await compare('adjust', (app) => app.openTab('Adjust'));
      await compare('adjust-values', async (app) => {
        await app.pressOnSlider('Shift+ArrowRight', 2);
        await app.chooseTool('Tint');
        await app.pressOnSlider('Shift+ArrowLeft', 2);
      });
      await compare(
        'held-original',
        async (app) => {
          await app.button('Hold to see the original').hover();
          await app.page.mouse.down();
        },
        { hover: false },
      );
      await pair.both((app) => app.page.mouse.up());
      await compare('photos-tab', (app) => app.openTab('Photos'));

      await compare('cell-zoom', async (app) => {
        await app.openTab('Layout');
        await app.clickCell(0);
      });
      await compare('cell-zoomed', (app) =>
        app.pressOnSlider('Shift+ArrowRight', 5),
      );
      await compare('cell-fit', (app) => app.chooseFitTool());
      await compare('cell-center', (app) =>
        app.button('Center').first().click(),
      );
      await compare('cell-align', (app) => app.chooseTool('Align'));
      await compare('cell-swap', (app) => app.chooseTool('Swap'));
      await compare('cell-menu', async (app) => {
        await app.chooseTool('Swap');
        await app.button('More').click();
      });
      await pair.both(async (app) => {
        await app.page.keyboard.press('Escape');
        await app.finishCellEditing();
      });

      await compare('main-menu', (app) => app.button('More').click());
      await compare('new-project-confirm', (app) =>
        app.page.getByRole('menuitem', { name: 'New project' }).click(),
      );
      await pair.both((app) => app.page.keyboard.press('Escape'));

      await compare('two-sheets', (app) => app.chooseMenuItem('Add sheet'));
      await compare('sheet-menu', (app) => app.button('Sheet 2 of 2').click());
      await pair.both((app) => app.page.keyboard.press('Escape'));
      await compare('overview', (app) => app.button('All sheets').click());
      await compare(
        'message-with-undo',
        async (app) => {
          await app.button('Sheet 1', app.dialog('Sheets')).click();
          await app.chooseMenuItem('Clear sheet');
        },
        {
          keepMessage: true,
          after: (app) => app.button('Undo', app.toast()).click(),
        },
      );

      await compare('export', (app) => app.openExport());
      await compare('export-end', scrollEverythingToTheEnd);
      await compare('export-borderless', async (app) => {
        await app.dialog('Export').getByRole('switch').click();
        await scrollEverythingToTheEnd(app);
      });
      await compare('edge-allowance', (app) =>
        app.button(/^Edge allowance/, app.dialog('Export')).click(),
      );
      await compare('edge-allowance-end', scrollEverythingToTheEnd);
      await compare('viewer', async (app) => {
        await app.closeDialog('Edge allowance');
        await app.button('Open image', app.dialog('Export')).click();
        await app.button('Close', app.dialog('Exported image')).waitFor();
      });
      await compare('export-all-sheets', async (app) => {
        await app.button('Close', app.dialog('Exported image')).click();
        await app.closeDialog('Export');
        await app.button('Sheet 2 of 2').click();
        await app.addPhotos([FOUR_PHOTOS[0]]);
        await app.openExport();
        await app.button('All sheets', app.dialog('Export')).click();
        await app.button('Save 2 images', app.dialog('Export')).waitFor();
      });
      await compare('export-all-sheets-end', scrollEverythingToTheEnd);
      await pair.both((app) => app.closeDialog('Export'));

      await compare('templates', async (app) => {
        await openTemplates(app);
        await saveTemplate(app, 'Mine');
      });
      await compare('templates-end', scrollEverythingToTheEnd);
      await compare('template-menu', (app) =>
        app.button('More for Mine').click(),
      );
      await compare('template-rename', async (app) => {
        await app.page.keyboard.press('Escape');
        await chooseTemplateAction(app, 'Mine', 'Rename');
      });
      // The shot is only of the rename field if the field still has the focus.
      await pair.both(async (app) => {
        await expect(
          app.page.getByRole('textbox', { name: 'Template name' }).last(),
        ).toBeFocused();
        await app.page.keyboard.press('Enter');
        await app.closeDialog('Templates');
      });

      await compare('landscape', (app) =>
        app.choosePaper('5×7 in', 'Landscape'),
      );
      // Wide screens show the tools in a side column, with no button to hide them.
      if (device === 'phone')
        await compare('tools-hidden', (app) =>
          app.button('Hide tools').click(),
        );
    });

// Layout leaves tiny rests in the numbers, such as 1.5e-05 px, which differ from one load to the next.
// Gives the reference's text back for both when only such rests differ.
function sameWithinLayoutNoise(
  candidate: string,
  reference: string,
): [candidate: string, reference: string] {
  const number = /-?\d+(\.\d+)?(e-?\d+)?/g;
  const numbers = (text: string) => (text.match(number) ?? []).map(Number);
  const rest = numbers(reference);
  const same =
    candidate.replace(number, '#') === reference.replace(number, '#') &&
    numbers(candidate).every(
      (value, index) => Math.abs(value - rest[index]) < 0.001,
    );
  return [same ? reference : candidate, reference];
}

// Motion that a script starts has no computed style, so record the calls instead. No timing is needed.
function recordAnimations() {
  const calls: unknown[] = [];
  Object.assign(window, { parityAnimations: calls });
  // oxlint-disable-next-line typescript/unbound-method -- called with .call below
  const animate = Element.prototype.animate;
  Element.prototype.animate = function (keyframes, options) {
    const animation = animate.call(this, keyframes, options);
    const effect = animation.effect as KeyframeEffect;
    calls.push({
      keyframes: effect.getKeyframes(),
      timing: effect.getTiming(),
    });
    return animation;
  };
}

test('scripts move the same things', async ({ openApp }, testInfo) => {
  const pair = await AppPair.open(openApp, testInfo, {
    viewport: PHONE,
    motion: 'no-preference',
    prepare: (page) => page.addInitScript(recordAnimations),
  });
  await pair.both((app) => app.addPhotos(FOUR_PHOTOS));
  const steps: [string, (app: InlayApp) => Promise<unknown>][] = [
    ['another tab', (app) => app.openTab('Frame')],
    ['another paper', (app) => app.choosePaper('5×7 in', 'Landscape')],
    ['a new sheet', (app) => app.chooseMenuItem('Add sheet')],
    ['the sheet before', (app) => app.clickSheetButton('Sheet 1 of 2')],
    ['tools hidden', (app) => app.button('Hide tools').click()],
  ];
  const take = (app: InlayApp) =>
    app.page.evaluate(() =>
      JSON.stringify(
        (
          window as unknown as { parityAnimations: unknown[] }
        ).parityAnimations.splice(0),
      ),
    );
  await pair.both(take);
  for (const [name, step] of steps) {
    const calls: string[] = [];
    for (const app of [pair.reference, pair.candidate]) {
      await step(app);
      await app.waitForQuietPage();
      await app.settleEdit();
      calls.push(await take(app));
    }
    expect(calls[0], `the old app animates: ${name}`).not.toBe('[]');
    expectParity('motion', name, ...sameWithinLayoutNoise(calls[1], calls[0]));
  }
});
