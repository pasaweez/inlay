// Runs the whole suite several times in a row and reports each time, to show up flaky tests.
// `node scripts/repeat-suite.ts [runs]`
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PARITY_ROOT } from '../harness/cdn.ts';

const runs = Number(process.argv[2] ?? 6);
const output = join(PARITY_ROOT, '../../scratch/parity');
mkdirSync(output, { recursive: true });
const rows = [
  '| Run | Result | Passed | Failed | Skipped | Flaky | Seconds |',
  '|---|---|---|---|---|---|---|',
];
let failedRuns = 0;
for (let run = 1; run <= runs; run++) {
  const reportPath = join(output, `run-${run}.json`);
  const started = Date.now();
  const { status } = spawnSync(
    'npx',
    ['playwright', 'test', '--reporter=json'],
    {
      cwd: PARITY_ROOT,
      stdio: 'ignore',
      env: { ...process.env, PLAYWRIGHT_JSON_OUTPUT_NAME: reportPath },
    },
  );
  const seconds = Math.round((Date.now() - started) / 1000);
  const { stats } = JSON.parse(readFileSync(reportPath, 'utf8')) as {
    stats: {
      expected: number;
      unexpected: number;
      skipped: number;
      flaky: number;
    };
  };
  if (status !== 0) failedRuns++;
  rows.push(
    `| ${run} | ${status === 0 ? 'green' : 'RED'} | ${stats.expected} | ${stats.unexpected} | ${stats.skipped} | ${stats.flaky} | ${seconds} |`,
  );
  console.log(rows.at(-1));
  writeFileSync(join(output, 'repeat.md'), `${rows.join('\n')}\n`);
}
process.exit(failedRuns ? 1 : 0);
