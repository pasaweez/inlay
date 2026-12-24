// Breaks a copy of the old app in one way at a time and requires the suite to fail each time.
// An unbroken copy goes through the same path first and must pass.
// `node scripts/mutation-check.ts [id ...]` runs only the named mutations.
import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { PARITY_ROOT } from '../harness/cdn.ts';
import type { Mutation } from './mutations.ts';

interface Report {
  suites?: Suite[];
  stats: { expected: number; unexpected: number };
}
interface Suite {
  suites?: Suite[];
  specs?: {
    title: string;
    file: string;
    tests: { results: { status: string; errors: { message: string }[] }[] }[];
  }[];
}

const original = readFileSync(join(PARITY_ROOT, '../../index.html'), 'utf8');

// Every `mutations*.ts` here, so each part of the suite keeps its own list.
const mutations: Mutation[] = [];
for (const file of readdirSync(import.meta.dirname).sort())
  if (/^mutations.*\.ts$/.test(file)) {
    const list = (await import(`./${file}`)) as { mutations: Mutation[] };
    mutations.push(...list.mutations);
  }
const ids = mutations.map((mutation) => mutation.id);
const repeated = ids.filter((id, index) => ids.indexOf(id) !== index);
if (repeated.length) throw new Error(`Repeated ids: ${repeated.join(', ')}`);

function apply({ id, replacements }: Mutation) {
  return replacements.reduce((html, [from, to]) => {
    const count = html.split(from).length - 1;
    if (count !== 1)
      throw new Error(`${id}: found ${count} times, expected once: ${from}`);
    return html.replace(from, () => to);
  }, original);
}

function failuresOf(suite: Suite): { test: string; message: string }[] {
  const own = (suite.specs ?? []).flatMap((spec) =>
    spec.tests
      .flatMap((test) => test.results)
      .filter(
        (result) => result.status === 'failed' || result.status === 'timedOut',
      )
      .map((result) => ({
        test: `${spec.file}: ${spec.title}`,
        message: result.errors[0]?.message ?? result.status,
      })),
  );
  return [...own, ...(suite.suites ?? []).flatMap(failuresOf)];
}

function runSuite(folder: string, html: string, stopEarly: boolean) {
  const candidate = join(folder, 'index.html');
  const reportPath = join(folder, 'report.json');
  writeFileSync(candidate, html);
  rmSync(reportPath, { force: true });
  spawnSync(
    'npx',
    [
      'playwright',
      'test',
      '--project=chromium',
      '--grep-invert=@known-bug',
      '--reporter=json',
      `--output=${join(folder, 'results')}`,
      ...(stopEarly ? ['--max-failures=1'] : []),
    ],
    {
      cwd: PARITY_ROOT,
      stdio: 'ignore',
      env: {
        ...process.env,
        INLAY_CANDIDATE: 'old',
        INLAY_NEW_URL: '',
        INLAY_CANDIDATE_HTML: candidate,
        PLAYWRIGHT_JSON_OUTPUT_NAME: reportPath,
      },
    },
  );
  const report = JSON.parse(readFileSync(reportPath, 'utf8')) as Report;
  return {
    passed: report.stats.expected,
    failures: (report.suites ?? []).flatMap(failuresOf),
  };
}

const wanted = process.argv.slice(2);
const chosen = wanted.length
  ? mutations.filter((mutation) => wanted.includes(mutation.id))
  : mutations;
chosen.forEach(apply);

const folder = mkdtempSync(join(tmpdir(), 'inlay-mutation-'));
const rows: string[] = [];
let survivors = 0;
try {
  const control = runSuite(folder, original, false);
  console.log(
    `unbroken copy: ${control.passed} passed, ${control.failures.length} failed`,
  );
  if (control.failures.length || !control.passed)
    throw new Error('The unbroken copy must pass');
  for (const mutation of chosen) {
    const started = Date.now();
    const [failure] = runSuite(folder, apply(mutation), true).failures;
    // A crash or a timeout is not proof. A catch is a failed expectation.
    const caught = failure?.message.includes('expect') ?? false;
    if (!caught) survivors++;
    const reason = stripVTControlCharacters(failure?.message ?? '').split(
      '\n',
    )[0];
    const row = `| ${mutation.id} | ${mutation.area} | ${mutation.change} | ${caught ? 'caught' : failure ? 'not proven' : 'SURVIVED'} | ${failure?.test ?? ''} | ${reason} |`;
    rows.push(row);
    console.log(`${row} ${Math.round((Date.now() - started) / 1000)}s`);
  }
} finally {
  rmSync(folder, { recursive: true, force: true });
}
const table = [
  '| Id | Area | Break | Result | First test that failed | Message |',
  '|---|---|---|---|---|---|',
  ...rows,
].join('\n');
const output = join(PARITY_ROOT, '../../scratch/parity');
mkdirSync(output, { recursive: true });
writeFileSync(join(output, 'mutations.md'), `${table}\n`);
console.log(
  `${chosen.length - survivors} of ${chosen.length} mutations caught`,
);
process.exit(survivors ? 1 : 0);
