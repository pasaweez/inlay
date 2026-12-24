// Shared by the runs: a static server, the scene, and the input paths.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const spikeDir = fileURLToPath(new URL('..', import.meta.url));
const oldApp = resolve(spikeDir, '../../index.html');
export const viewport = { width: 1280, height: 800 };
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
};

export async function serve(distDir) {
  const server = createServer(async (request, response) => {
    const path = new URL(request.url, 'http://local').pathname;
    const file = path === '/old.html' ? oldApp : join(spikeDir, distDir, path);
    try {
      const body = await readFile(file);
      response.writeHead(200, { 'content-type': types[extname(file)] ?? '' });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return { url: `http://127.0.0.1:${server.address().port}`, server };
}

/** Four pictures of 1500 x 1000 photo pixels, made once. */
export async function makePhotos(browser) {
  const page = await browser.newPage();
  const urls = await page.evaluate(() =>
    ['#e2725b', '#7fb3d5', '#a7c48a', '#c792b5'].map((color, n) => {
      const canvas = document.createElement('canvas');
      canvas.width = 1500;
      canvas.height = 1000;
      const g = canvas.getContext('2d');
      const sky = g.createLinearGradient(0, 0, 0, 1000);
      sky.addColorStop(0, '#f6e7c4');
      sky.addColorStop(1, color);
      g.fillStyle = sky;
      g.fillRect(0, 0, 1500, 1000);
      for (let i = 0; i < 400; i++) {
        g.fillStyle = `hsl(${(i * 47 + n * 90) % 360} 45% 45%)`;
        g.fillRect((i * 193) % 1500, 500 + ((i * 89) % 500), 60, 40);
      }
      return canvas.toDataURL('image/jpeg', 0.92);
    }),
  );
  await page.close();
  return urls;
}

function failOnPageError(page) {
  page.on('pageerror', (error) => {
    console.error(error);
    process.exit(1);
  });
}

export async function openOld(context, url, photos) {
  const page = await context.newPage();
  failOnPageError(page);
  await page.addInitScript(() => {
    const create = window.createImageBitmap;
    window.bitmapCount = 0;
    window.createImageBitmap = async (...args) => {
      const bitmap = await create(...args);
      window.bitmapCount++;
      return bitmap;
    };
  });
  await page.goto(`${url}/old.html?test`);
  await page.waitForFunction(() => window.__inlay?.hist.length === 1);
  await page.locator('#emptyIn').setInputFiles(
    photos.map((dataUrl, i) => ({
      name: `photo${i}.jpg`,
      mimeType: 'image/jpeg',
      buffer: Buffer.from(dataUrl.split(',')[1], 'base64'),
    })),
  );
  await page.waitForFunction(
    () => window.__inlay.hist.length === 2 && window.bitmapCount >= 4,
  );
  await page.evaluate(() => {
    const app = window.__inlay;
    const first = app.sh();
    app.P.sheets.push({ ...structuredClone(first), id: 'sheet2' });
    first.cells[0].s = 2;
    app.commit();
    app.select(0);
  });
  await sleep(1500); // toasts, animations, and the Sheet Strip end
  const size = await page.evaluate(() => {
    const canvas = document.querySelector('#cv');
    const box = canvas.getBoundingClientRect();
    return {
      width: canvas.width,
      height: canvas.height,
      cssWidth: box.width,
      cssHeight: box.height,
    };
  });
  return { page, size };
}

export async function openOption(context, url, option, size, photos) {
  const page = await context.newPage();
  failOnPageError(page);
  await page.goto(`${url}/${option}.html?${new URLSearchParams(size)}`);
  await page.locator('canvas.preview[data-ready=true]').waitFor();
  await page.evaluate((urls) => window.spike.loadScene(urls), photos);
  await sleep(1500);
  return { page };
}

/** Where the pointer goes: the center of the first Cell, and the low part of the Ruler. */
export async function getTargets(page, isOld) {
  return page.evaluate((isOld) => {
    const canvas = document.querySelector(isOld ? '#cv' : 'canvas.preview');
    const box = canvas.getBoundingClientRect();
    const ruler = document
      .querySelector(isOld ? '#ru' : '.ruler')
      .getBoundingClientRect();
    // Grid of 4: the first Cell is about the top left quarter.
    return {
      drag: { x: box.x + box.width * 0.27, y: box.y + box.height * 0.27 },
      cell: { width: box.width * 0.46, height: box.height * 0.46 },
      ruler: { x: ruler.x + ruler.width / 2, y: ruler.y + ruler.height - 6 },
    };
  }, isOld);
}

/** Goes past the Offset Limit on both axes (1.75 Cells wide, 0.5 Cells high). */
export function dragPath(targets) {
  return (seconds) => ({
    x:
      targets.drag.x +
      2 * targets.cell.width * Math.sin((2 * Math.PI * seconds) / 2.2),
    y:
      targets.drag.y +
      0.7 * targets.cell.height * Math.sin((2 * Math.PI * seconds) / 1.1),
  });
}
/** Zoom goes back and forth between 110 % and 490 %. The Ruler has 1.4 CSS pixels for each percent. */
export function zoomPath(targets) {
  const phase = -Math.asin(100 / 190);
  return (seconds) => {
    const percent = 300 + 190 * Math.sin((2 * Math.PI * seconds) / 2.2 + phase);
    return { x: targets.ruler.x - (percent - 200) * 1.4, y: targets.ruler.y };
  };
}

/** Asks for a move each 8 ms. Each move waits for the page, so about 60 go out each second. The path follows the clock. */
export async function movePointer(page, path, durationMs) {
  const start = Date.now();
  let moves = 0;
  for (
    let next = 8;
    next <= durationMs;
    next = Math.max(next + 8, Date.now() - start)
  ) {
    await sleep(Math.max(0, start + next - Date.now()));
    const point = path((Date.now() - start) / 1000);
    await page.mouse.move(point.x, point.y);
    moves++;
  }
  return moves;
}

export function percentile(values, share) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))];
}
export const median = (values) => percentile(values, 0.5);
export const round = (value) => Math.round(value * 10) / 10;
