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
import { chromium, type Browser, type Page } from '@playwright/test';

const APP_URL = process.argv[2] ?? 'https://inlay.helix-code-labs.com/';
const SHOWCASE_FOLDER = join(import.meta.dirname, '../../../docs/showcase');
const PHOTOS = readdirSync(join(SHOWCASE_FOLDER, 'photos'))
  .sort()
  .map((name) => join(SHOWCASE_FOLDER, 'photos', name));
const CLIP_WIDTH_PX = 390;
const CLIP_FPS = 15;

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

/** Out and back, so that the clip ends as it starts. */
async function dragOutAndBack(page: Page, start: Point, moveXPx: number) {
  const end = { x: start.x + moveXPx, y: start.y };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await wait(page, 150);
  await glide(page, start, end, 900);
  await wait(page, 350);
  await glide(page, end, start, 1100);
  await wait(page, 350);
  await page.mouse.up();
}

async function dragFirstPhoto(page: Page) {
  const canvas = (await page.locator('canvas').first().boundingBox())!;
  await dragOutAndBack(
    page,
    { x: canvas.x + canvas.width * 0.27, y: canvas.y + canvas.height * 0.38 },
    55,
  );
}

/** Ends on the screen it starts with, so that the loop has no jump. */
async function playSteps(page: Page) {
  await wait(page, 1000);
  await tap(page, 'Feature + row', 'button');
  await wait(page, 1000);
  await tap(page, 'Grid of 4', 'button');
  await wait(page, 800);
  await tap(page, 'Frame', 'tab');
  await wait(page, 500);
  const ruler = (await page.getByRole('slider').first().boundingBox())!;
  // Near the lower edge, so that the finger does not cover the number.
  await dragOutAndBack(
    page,
    { x: ruler.x + ruler.width * 0.9, y: ruler.y + ruler.height - 3 },
    -ruler.width * 0.8,
  );
  await wait(page, 300);
  await dragFirstPhoto(page);
  await wait(page, 300);
  await tap(page, 'Layout', 'tab');
  await wait(page, 600);
}

async function recordClip(browser: Browser, framesFolder: string) {
  const page = await browser.newPage({
    viewport: { width: CLIP_WIDTH_PX, height: 700 },
    deviceScaleFactor: 2,
  });
  await openWithPhotos(page);
  await tap(page, 'Frame', 'tab');
  await tap(page, 'Spacing', 'button');
  // The app explains the first drag in a Toast. Do it now, so that it does not cover the photo later.
  await dragFirstPhoto(page);
  await tap(page, 'Layout', 'tab');
  await wait(page, 3000);
  await addTouchDot(page);

  const frames: { file: string; atSeconds: number }[] = [];
  const session = await page.context().newCDPSession(page);
  session.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = join(framesFolder, `${frames.length}.png`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    frames.push({ file, atSeconds: metadata.timestamp! });
    void session.send('Page.screencastFrameAck', { sessionId });
  });
  await session.send('Page.startScreencast', { format: 'png' });
  await playSteps(page);
  await session.send('Page.stopScreencast');
  await page.close();
  return frames;
}

/** The browser sends a frame only when something changed, so each one gets its own duration. */
function encodeGif(
  frames: readonly { file: string; atSeconds: number }[],
  framesFolder: string,
) {
  const list = frames.flatMap(({ file, atSeconds }, index) => {
    const nextAtSeconds = frames[index + 1]?.atSeconds ?? atSeconds + 0.8;
    return [`file '${file}'`, `duration ${nextAtSeconds - atSeconds}`];
  });
  const listFile = join(framesFolder, 'frames.txt');
  writeFileSync(
    listFile,
    [...list, `file '${frames.at(-1)!.file}'`].join('\n'),
  );
  const filter = `fps=${CLIP_FPS},scale=${CLIP_WIDTH_PX}:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=full[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`;
  execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      listFile,
      '-vf',
      filter,
      join(SHOWCASE_FOLDER, 'place-photos.gif'),
    ],
    { stdio: 'inherit' },
  );
}

const framesFolder = mkdtempSync(join(tmpdir(), 'inlay-clip-'));
const browser = await chromium.launch();
try {
  await takeStill(browser, 'light');
  await takeStill(browser, 'dark');
  encodeGif(await recordClip(browser, framesFolder), framesFolder);
} finally {
  await browser.close();
  rmSync(framesFolder, { recursive: true });
}
for (const name of readdirSync(SHOWCASE_FOLDER))
  console.log(name, statSync(join(SHOWCASE_FOLDER, name)).size);
