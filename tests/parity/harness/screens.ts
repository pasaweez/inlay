import type { Page, TestInfo } from '@playwright/test';
import { expectSamePixels } from './images.ts';
import type { InlayApp } from './inlay-app.ts';
import type { AppPair } from './pair.ts';

// Chromium can keep old anti-aliased edges after a partial repaint, so two equal pages could differ by
// a few pixels. Drawing everything again removes that. Opacity, unlike visibility, keeps the focus.
function repaintAll(page: Page) {
  return page.evaluate(async () => {
    const root = document.documentElement;
    const frames = () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
    root.style.opacity = '0';
    await frames();
    root.style.removeProperty('opacity');
    await frames();
  });
}

// The ruler keeps glowing for a moment after it moves, so wait until two shots in a row agree.
async function stableScreenshot(page: Page) {
  await repaintAll(page);
  let previous = await page.screenshot();
  for (let attempt = 0; attempt < 30; attempt++) {
    await page.waitForTimeout(100);
    const next = await page.screenshot();
    if (next.equals(previous)) return next;
    previous = next;
  }
  throw new Error('The screen never stopped changing');
}

/** Walks both apps through the same screens and compares each one. */
export function screenWalk(pair: AppPair, testInfo: TestInfo) {
  return async function compare(
    name: string,
    step?: (app: InlayApp) => Promise<unknown>,
    { keepMessage = false } = {},
  ) {
    const shots: Buffer[] = [];
    for (const app of [pair.reference, pair.candidate]) {
      await step?.(app);
      if (!keepMessage) await app.waitForNoMessage();
      shots.push(await stableScreenshot(app.page));
    }
    await expectSamePixels(testInfo, name, shots[0], shots[1]);
  };
}

/** Moves every scrolling list and card to its far end, to show what the first view hides. */
export function scrollEverythingToTheEnd(app: InlayApp) {
  return app.page.evaluate(() => {
    for (const element of document.querySelectorAll('*')) {
      element.scrollLeft = element.scrollWidth;
      element.scrollTop = element.scrollHeight;
    }
  });
}
