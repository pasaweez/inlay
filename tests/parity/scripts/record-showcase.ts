// Makes the pictures and the clip of the README again. Needs ffmpeg.
// Usage: node scripts/record-showcase.ts [address of the app]
import { execFileSync } from 'node:child_process';
import {
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, type Browser, type Page } from '@playwright/test';

const APP_URL = process.argv[2] ?? 'https://inlay.helix-code-labs.com/';
const SHOWCASE_FOLDER = join(import.meta.dirname, '../../../docs/showcase');
const PHOTOS = readdirSync(join(SHOWCASE_FOLDER, 'photos'))
  .sort()
  .map((name) => join(SHOWCASE_FOLDER, 'photos', name));
const CLIP_WIDTH_PX = 390;
const APP_HEIGHT_PX = 700;
// The same height as in print-story.html.
const CAPTION_HEIGHT_PX = 84;
const CLIP_FPS = 12;

process.env.PLAYWRIGHT_BROWSERS_PATH ??= join(
  import.meta.dirname,
  '../browsers',
);

async function openWithPhotos(page: Page) {
  await page.goto(APP_URL);
  await page.locator('input[type=file]').first().setInputFiles(PHOTOS);
  await page
    .getByRole('button', { name: 'Export' })
    .and(page.locator(':enabled'))
    .waitFor();
  // The photos fade in.
  await page.waitForTimeout(1500);
}

async function takeStill(browser: Browser, colorScheme: 'light' | 'dark') {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 760 },
    deviceScaleFactor: 2,
    colorScheme,
  });
  await openWithPhotos(page);
  await page.screenshot({
    path: join(SHOWCASE_FOLDER, `editor-${colorScheme}.jpg`),
    quality: 88,
  });
  await page.close();
}

/** A recording has no finger, so this dot shows where it is. */
async function addTouchDot(page: Page) {
  await page.evaluate(() => {
    const dot = document.createElement('div');
    dot.style.cssText =
      'position:fixed;left:0;top:0;width:36px;height:36px;margin:-18px;border-radius:50%;background:rgba(40,40,40,.35);box-shadow:0 0 0 2px rgba(255,255,255,.8);opacity:0;transition:opacity .15s;pointer-events:none;z-index:2147483647';
    document.body.append(dot);
    const show = (opacity: string) => () => (dot.style.opacity = opacity);
    addEventListener('pointerdown', show('1'), true);
    addEventListener('pointerup', show('0'), true);
    addEventListener(
      'pointermove',
      (event) =>
        (dot.style.transform = `translate(${event.clientX}px,${event.clientY}px)`),
      true,
    );
  });
}

type Point = { x: number; y: number };
const wait = (page: Page, ms: number) => page.waitForTimeout(ms);

/** Moves like a hand: slow at both ends. */
async function glide(page: Page, from: Point, to: Point, durationMs: number) {
  const steps = Math.round(durationMs / 16);
  for (let step = 1; step <= steps; step++) {
    const t = (1 - Math.cos((Math.PI * step) / steps)) / 2;
    await page.mouse.move(
      from.x + (to.x - from.x) * t,
      from.y + (to.y - from.y) * t,
    );
    await wait(page, 10);
  }
}

async function tap(page: Page, name: string, role: 'tab' | 'button') {
  const box = await page.getByRole(role, { name }).first().boundingBox();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await wait(page, 120);
  await page.mouse.up();
}

async function dragFirstPhoto(page: Page, moveXPx: number) {
  const canvas = (await page.locator('canvas').first().boundingBox())!;
  const start = {
    x: canvas.x + canvas.width * 0.27,
    y: canvas.y + canvas.height * 0.38,
  };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await wait(page, 150);
  await glide(page, start, { x: start.x + moveXPx, y: start.y }, 1100);
  await wait(page, 350);
  await page.mouse.up();
}

/** The app part of the story, with the time of each step and the file that the app saved. */
async function playSteps(page: Page, printFile: string) {
  await wait(page, 900);
  const dragAt = Date.now();
  await wait(page, 500);
  await dragFirstPhoto(page, 40);
  await wait(page, 500);
  await tap(page, 'Done', 'button');
  await wait(page, 700);
  const exportAt = Date.now();
  await wait(page, 300);
  await tap(page, 'Export', 'button');
  await wait(page, 1300);
  const download = page.waitForEvent('download');
  await tap(page, 'Save file', 'button');
  await (await download).saveAs(printFile);
  await wait(page, 600);
  return { dragAt, exportAt, endAt: Date.now() };
}

async function recordApp(browser: Browser, framesFolder: string) {
  const page = await browser.newPage({
    viewport: { width: CLIP_WIDTH_PX, height: APP_HEIGHT_PX },
    deviceScaleFactor: 2,
  });
  await openWithPhotos(page);
  // The app explains the first drag in a Toast. Do it now, so that it does not cover the photo later.
  await dragFirstPhoto(page, 30);
  await tap(page, 'Done', 'button');
  await tap(page, 'Undo', 'button');
  await wait(page, 4000);
  await addTouchDot(page);
  const sheet = (await page.locator('canvas').first().boundingBox())!;

  const shots: { file: string; atMs: number }[] = [];
  const session = await page.context().newCDPSession(page);
  session.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = join(framesFolder, `app-${shots.length}.png`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    shots.push({ file, atMs: metadata.timestamp! * 1000 });
    void session.send('Page.screencastFrameAck', { sessionId });
  });
  await session.send('Page.startScreencast', { format: 'png' });
  const startAt = Date.now();
  const print = join(framesFolder, 'print.jpg');
  const { dragAt, exportAt, endAt } = await playSteps(page, print);
  await session.send('Page.stopScreencast');
  await page.close();
  const toSeconds = (atMs: number) => Math.max(atMs - startAt, 0) / 1000;
  return {
    frames: shots.map(({ file, atMs }) => ({
      file: pathToFileURL(file).href,
      atSeconds: toSeconds(atMs),
    })),
    photos: PHOTOS.map((file) => pathToFileURL(file).href),
    print: pathToFileURL(print).href,
    sheet,
    dragSeconds: toSeconds(dragAt),
    exportSeconds: toSeconds(exportAt),
    endSeconds: toSeconds(endAt),
  };
}

/** Puts the captions, the loose photos, and the printed sheet around the app. */
async function recordStory(browser: Browser, framesFolder: string) {
  const story = await recordApp(browser, framesFolder);
  const page = await browser.newPage({
    viewport: {
      width: CLIP_WIDTH_PX,
      height: CAPTION_HEIGHT_PX + APP_HEIGHT_PX,
    },
    deviceScaleFactor: 2,
  });
  await page.goto(
    pathToFileURL(join(import.meta.dirname, 'print-story.html')).href,
  );
  const lengthSeconds = await page.evaluate<number>(
    `prepare(${JSON.stringify(story)})`,
  );
  for (let index = 0; index < lengthSeconds * CLIP_FPS; index++) {
    await page.evaluate(`render(${index / CLIP_FPS})`);
    const name = `story-${String(index).padStart(4, '0')}.png`;
    await page.screenshot({ path: join(framesFolder, name) });
  }
  await page.close();
}

function encodeGif(framesFolder: string) {
  const filter = `scale=${CLIP_WIDTH_PX}:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=full[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`;
  const input = join(framesFolder, 'story-%04d.png');
  const output = join(SHOWCASE_FOLDER, 'print-a-sheet.gif');
  execFileSync(
    'ffmpeg',
    // prettier-ignore
    ['-v', 'error', '-y', '-framerate', `${CLIP_FPS}`, '-i', input, '-vf', filter, output],
    { stdio: 'inherit' },
  );
}

const framesFolder = mkdtempSync(join(tmpdir(), 'inlay-clip-'));
const browser = await chromium.launch();
try {
  await takeStill(browser, 'light');
  await takeStill(browser, 'dark');
  await recordStory(browser, framesFolder);
  encodeGif(framesFolder);
} finally {
  await browser.close();
  rmSync(framesFolder, { recursive: true });
}
for (const name of readdirSync(SHOWCASE_FOLDER))
  console.log(name, statSync(join(SHOWCASE_FOLDER, name)).size);
