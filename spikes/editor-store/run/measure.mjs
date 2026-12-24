// node run/measure.mjs timing | throttled | commits
import { writeFile } from 'node:fs/promises';
import { loadavg, cpus } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import * as common from './common.mjs';
const { median, percentile, round, sleep, spikeDir } = common;

const kind = process.argv[2] ?? 'timing';
const throttle = kind === 'throttled' ? 4 : 1;
const isCommits = kind === 'commits';
const orders = [
  ['old', 'reducer', 'external'],
  ['reducer', 'external', 'old'],
  ['external', 'old', 'reducer'],
  ['old', 'external', 'reducer'],
  ['reducer', 'old', 'external'],
];
const DURATION_MS = 5000;

const { url, server } = await common.serve(
  isCommits ? 'dist-profiling' : 'dist',
);
const browser = await chromium.launch();
const photos = await common.makePhotos(browser);
const newContext = () =>
  browser.newContext({ viewport: common.viewport, deviceScaleFactor: 1 });

// The canvas size of the old app is the size for all.
const first = await newContext();
const { size } = await common.openOld(first, url, photos);
await first.close();

async function idleProbe() {
  const context = await newContext();
  const page = await context.newPage();
  const times = await page.evaluate(
    () =>
      new Promise((done) => {
        const times = [];
        let last = performance.now();
        const end = last + 2000;
        const step = (now) => {
          times.push(now - last);
          last = now;
          if (now < end) requestAnimationFrame(step);
          else done(times.slice(1));
        };
        requestAnimationFrame(step);
      }),
  );
  await context.close();
  return { p95Ms: round(percentile(times, 0.95)), load1: round(loadavg()[0]) };
}

const startRecording = () => {
  const record = (window.record = {
    frames: [],
    longTasks: [],
    pointerMoves: 0,
    textChanges: 0,
    isOn: true,
  });
  // Proof that the input arrived, the same in all three apps.
  addEventListener(
    'pointermove',
    () => record.isOn && record.pointerMoves++,
    true,
  );
  new MutationObserver(() => record.isOn && record.textChanges++).observe(
    document.querySelector('#rb') ?? document.querySelector('.bubble'),
    { childList: true, characterData: true, subtree: true },
  );
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries())
      record.longTasks.push(entry.duration);
  }).observe({ type: 'longtask' });
  let last;
  const step = (now) => {
    if (!record.isOn) return;
    if (last !== undefined) record.frames.push(now - last);
    last = now;
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  if (window.spike) {
    window.commitCounter = 0;
    window.renderCounts = {};
    for (const key of Object.keys(window.spike.counters))
      window.spike.counters[key] = 0;
  }
};

async function measureInput(page, session, path) {
  const metrics = async () =>
    Object.fromEntries(
      (await session.send('Performance.getMetrics')).metrics.map((m) => [
        m.name,
        m.value,
      ]),
    );
  const start = path(0);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.evaluate(startRecording);
  const before = await metrics();
  const moves = await common.movePointer(page, path, DURATION_MS);
  const after = await metrics();
  const record = await page.evaluate(() => {
    window.record.isOn = false;
    return {
      ...window.record,
      commits: window.commitCounter,
      renders: { ...window.renderCounts },
      counters: window.spike ? { ...window.spike.counters } : null,
    };
  });
  await page.mouse.up();
  await sleep(1500);
  const result = {
    movesSent: moves,
    movesReceived: record.pointerMoves,
    zoomTextChanges: record.textChanges,
    frameCount: record.frames.length,
    frameMedianMs: round(median(record.frames)),
    frameP95Ms: round(percentile(record.frames, 0.95)),
    longTaskCount: record.longTasks.length,
    longTaskTotalMs: round(record.longTasks.reduce((a, b) => a + b, 0)),
    scriptMs: round((after.ScriptDuration - before.ScriptDuration) * 1000),
    taskMs: round((after.TaskDuration - before.TaskDuration) * 1000),
  };
  if (record.counters && isCommits)
    Object.assign(result, {
      reactCommits: record.commits,
      renders: record.renders,
      counters: record.counters,
    });
  return result;
}

async function readEnd(page, name) {
  return page.evaluate((name) => {
    if (name === 'old') {
      const cell = window.__inlay.sh().cells[0];
      return {
        zoomRatio: cell.s,
        offsetXCellFraction: cell.ox,
        historySteps: window.__inlay.hist.length,
      };
    }
    const { editor, getHistoryLength } = window.spike;
    const cell = editor.store.getState().project.sheets[0].cells[0];
    return {
      zoomRatio: cell.zoomRatio,
      offsetXCellFraction: cell.offsetXCellFraction,
      shownZoom: document.querySelector('.bubble').textContent,
      isRenderedStateNewest: window.renderedState
        ? window.renderedState === editor.store.getState()
        : null,
      historySteps: getHistoryLength(),
    };
  }, name);
}

async function run(name) {
  const probeBefore = await idleProbe();
  const context = await newContext();
  const { page } =
    name === 'old'
      ? await common.openOld(context, url, photos)
      : await common.openOption(context, url, name, size, photos);
  const session = await context.newCDPSession(page);
  await session.send('Performance.enable');
  await session.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  const targets = await common.getTargets(page, name === 'old');
  const drag = await measureInput(page, session, common.dragPath(targets));
  const zoom = await measureInput(page, session, common.zoomPath(targets));
  const end = await readEnd(page, name);
  await context.close();
  return { name, drag, zoom, end, probeBefore, probeAfter: await idleProbe() };
}

const isDisturbed = (runs) =>
  runs.some((r) =>
    [r.probeBefore, r.probeAfter].some(
      (p) => p.p95Ms > 20 || p.load1 > 2 * cpus().length,
    ),
  );

const rounds = [];
const rejected = [];
for (let i = 0; i < 5;) {
  const runs = [];
  for (const name of orders[i])
    if (!isCommits || name !== 'old') runs.push(await run(name));
  if (!isCommits && isDisturbed(runs) && rejected.length < 5)
    rejected.push({ round: i + 1, runs });
  else {
    rounds.push({ round: i + 1, isDisturbed: isDisturbed(runs), runs });
    i++;
  }
  console.log(
    'round',
    i,
    'load',
    round(loadavg()[0]),
    'rejected',
    rejected.length,
  );
}

const summary = {};
for (const name of ['old', 'reducer', 'external']) {
  const runs = rounds.flatMap((r) => r.runs).filter((r) => r.name === name);
  if (!runs.length) continue;
  summary[name] = {};
  for (const input of ['drag', 'zoom']) {
    const of = (key) => runs.map((r) => r[input][key]);
    const spread = (key) => ({
      median: median(of(key)),
      min: Math.min(...of(key)),
      max: Math.max(...of(key)),
    });
    const keys = isCommits
      ? ['movesSent', 'reactCommits']
      : [
          'frameMedianMs',
          'frameP95Ms',
          'longTaskCount',
          'scriptMs',
          'taskMs',
          'movesSent',
        ];
    summary[name][input] = Object.fromEntries(
      keys.map((key) => [key, spread(key)]),
    );
  }
}
const result = {
  kind,
  chromiumVersion: browser.version(),
  cpuThrottlingRate: throttle,
  viewport: common.viewport,
  canvasSize: size,
  coreCount: cpus().length,
  summary,
  rounds,
  rejected,
};
await writeFile(
  join(spikeDir, `results/${kind}.json`),
  JSON.stringify(result, null, 1) + '\n',
);
console.log(JSON.stringify(summary));
await browser.close();
server.close();
