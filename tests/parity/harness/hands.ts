// Hands and time for the behavior tests: a clock the test steps, undo, the ruler, and touch points.
import { expect, type Locator, type Page } from '@playwright/test';
import type { InlayApp } from './inlay-app.ts';
import type { OpenOptions } from './test.ts';

export const MM_PER_PERCENT_4X6 = 101.6 / 100;

/** The clock runs as usual until the test pauses it. */
export const withClock = (options: OpenOptions = {}): OpenOptions => ({
  ...options,
  prepare: async (page) => {
    await page.clock.install();
    await options.prepare?.(page);
  },
});

// Page timers stop here, so the helpers that wait for a quiet page cannot run after this.
export const pauseClock = async (app: InlayApp) =>
  app.page.clock.pauseAt((await app.page.evaluate(() => Date.now())) + 5_000);

export const pass = (app: InlayApp, milliseconds: number) =>
  app.page.clock.runFor(milliseconds);

/** Longer than every delay before a commit. */
export const passCommitDelay = (app: InlayApp) => pass(app, 500);

export const undo = (app: InlayApp) => app.page.keyboard.press('Control+z');
export const redo = (app: InlayApp) =>
  app.page.keyboard.press('Control+Shift+z');

/**
 * `gesture` must make exactly one history step. Make another edit before it, or a gesture that makes
 * no step would pass too.
 */
export async function expectOneUndoStep(
  app: InlayApp,
  gesture: () => Promise<unknown>,
) {
  const before = await app.project();
  await gesture();
  const after = await app.project();
  expect(after, 'the gesture changes the project').not.toEqual(before);
  await undo(app);
  expect(await app.project(), 'one Undo takes it all back').toEqual(before);
  await redo(app);
  expect(await app.project(), 'Redo brings it back').toEqual(after);
}

export async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('The element is not on the screen');
  return box;
}

/** A point on the scale, left of the value label, which opens the Number Pad. */
export async function rulerPoint(app: InlayApp) {
  const box = await boxOf(app.slider());
  return { x: box.x + box.width * 0.25, y: box.y + box.height * 0.7 };
}

/** With a paused clock the pointer has no speed, so the ruler does not slide on. */
export async function dragRuler(app: InlayApp, moveXCssPx: number) {
  const { x, y } = await rulerPoint(app);
  await app.page.mouse.move(x, y);
  await app.page.mouse.down();
  await app.page.mouse.move(x + moveXCssPx, y, { steps: 4 });
  await app.page.mouse.up();
  await passCommitDelay(app);
}

/** Counts the file dialogs that open. */
export function fileDialogs(page: Page) {
  let opened = 0;
  page.on('filechooser', () => opened++);
  return async () => {
    // Events arrive in order, so a round trip to the page delivers the ones before it.
    await page.evaluate(() => true);
    return opened;
  };
}

export type TouchPoint = { x: number; y: number; id: number };

/** Real touch points. Chromium only. */
export async function touchScreen(app: InlayApp) {
  const session = await app.page.context().newCDPSession(app.page);
  return (
    type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel',
    ...touchPoints: TouchPoint[]
  ) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
}

/** Slows every animation, so that a test can see one in the middle. Chromium only. */
export async function slowAnimations(app: InlayApp) {
  const session = await app.page.context().newCDPSession(app.page);
  await session.send('Animation.enable');
  await session.send('Animation.setPlaybackRate', { playbackRate: 0.01 });
}

export const nextFrames = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
