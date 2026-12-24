// The clamp check, the Strict Mode check, and getState() in the middle of a drag.
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import * as common from './common.mjs';
const { sleep, spikeDir } = common;

const size = { width: 425, height: 638, cssWidth: 425, cssHeight: 638 };
const browser = await chromium.launch();
const photos = await common.makePhotos(browser);
const newPage = async (url, option) => {
  const context = await browser.newContext({
    viewport: common.viewport,
    deviceScaleFactor: 1,
  });
  const { page } = await common.openOption(context, url, option, size, photos);
  return { context, page };
};

/** 60 frames: first with no change, then with Cell rects that move and make the draw loop clamp. */
async function checkClamp(url, option) {
  const { context, page } = await newPage(url, option);
  const result = await page.evaluate(async () => {
    const { editor, counters } = window.spike;
    const { store, engine } = editor;
    const frame = () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      );
    const offset = () =>
      store.getState().project.sheets[0].cells[0].offsetXCellFraction;
    // Put the Offset at its limit while the Cell is narrow.
    store.changeProject((project) => ({
      ...project,
      marginPercent: 10,
      sheets: project.sheets.map((sheet) => ({
        ...sheet,
        cells: sheet.cells.map((cell, i) =>
          i ? cell : { ...cell, offsetXCellFraction: 9 },
        ),
      })),
    }));
    store.commitChange();
    engine.requestDraw();
    await new Promise((done) => setTimeout(done, 800));
    const measure = async (step) => {
      window.commitCounter = 0;
      window.renderCounts = {};
      counters.clampWrites = 0;
      counters.draws = 0;
      const before = {
        offsetXCellFraction: offset(),
        commitCount: store.getState().commitCount,
      };
      for (let i = 1; i <= 60; i++) {
        step(i);
        await frame();
      }
      return {
        draws: counters.draws,
        clampWrites: counters.clampWrites,
        reactCommits: window.commitCounter,
        renders: { ...window.renderCounts },
        offsetBefore: before.offsetXCellFraction,
        offsetAfter: offset(),
        historyStepsAdded: store.getState().commitCount - before.commitCount,
      };
    };
    return {
      noChange: await measure(() => engine.requestDraw()),
      movingRects: await measure((i) => engine.setMarginOverride(10 - i / 6)),
    };
  });
  await context.close();
  return result;
}

/** A development build, where Strict Mode calls renders and reducers twice. */
async function checkStrictMode(url, option) {
  const { context, page } = await newPage(url, option);
  const history = () => page.evaluate(() => window.spike.getHistoryLength());
  const reset = () =>
    page.evaluate(() => {
      window.commitCounter = 0;
      window.renderCounts = {};
      for (const key of Object.keys(window.spike.counters))
        window.spike.counters[key] = 0;
    });
  const targets = await common.getTargets(page, false);
  const input = async (path) => {
    const start = path(0);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await reset();
    await common.movePointer(page, path, 900);
    const during = await page.evaluate(() => ({
      reactCommits: window.commitCounter,
      toolKeysRenderCalls: window.renderCounts.ToolKeys ?? 0,
      ...window.spike.counters,
    }));
    await page.mouse.up();
    await sleep(1000);
    return during;
  };
  const historyStepsAtStart = await history();
  const drag = await input(common.dragPath(targets));
  const historyStepsAfterDrag = await history();
  const zoom = await input(common.zoomPath(targets));
  const historyStepsAfterZoom = await history();
  await context.close();
  return {
    historyStepsAtStart,
    historyStepsAfterDrag,
    historyStepsAfterZoom,
    drag,
    zoom,
  };
}

const production = await common.serve('dist-profiling');
const development = await createServer({
  root: spikeDir,
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 5391, strictPort: true },
});
await development.listen();
const result = {};
for (const option of ['reducer', 'external'])
  result[option] = {
    clamp: await checkClamp(production.url, option),
    strictMode: await checkStrictMode('http://127.0.0.1:5391', option),
  };
await writeFile(
  join(spikeDir, 'results/checks.json'),
  JSON.stringify(result, null, 1) + '\n',
);
console.log(JSON.stringify(result));
await browser.close();
await development.close();
production.server.close();
