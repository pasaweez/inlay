// Runs place() and the Preview Bitmap code of the old app, cut from index.html.
import { readFileSync } from 'node:fs';

const source = readFileSync(
  new URL('../../../../index.html', import.meta.url),
  'utf8',
);

function cut(start: string, end: string): string {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw new Error(`Not in index.html: ${start}`);
  return source.slice(from, to);
}

export interface OldSheet {
  id: string;
  layoutId: string;
  cells: Record<string, unknown>[];
}
export interface OldPlacing {
  P: { sheets: OldSheet[]; cur: number; style: { fit: string } };
  anims: Map<string, { wait: string }>;
  toasts: string[];
}

// Compiled once: the tests place thousands of times.
function compilePlace() {
  const declarations = [
    cut('const grid=', 'const FRAME='),
    cut("const TK='collage", 'let MM='),
    cut('const fitOf=', 'const NEWSTYLE='),
    cut('function place(', 'async function ingest'),
  ].join('\n');
  // eslint-disable-next-line typescript/no-implied-eval, typescript/no-unsafe-call
  return new Function(
    'P',
    'ids',
    'start',
    'replace',
    `const anims = new Map(), toasts = [], toast = (message) => toasts.push(message);
    const performance = {now: () => 0};
    ${declarations}
    let isBroken = false;
    try { place(ids, start, replace) } catch (error) { isBroken = true }
    return {P, anims, toasts, isBroken};`,
  ) as (...args: unknown[]) => OldPlacing & { isBroken: boolean };
}
const runPlace = compilePlace();

/** Changes `project` in place, as the old app does. */
export function placeWithOldApp(
  project: OldPlacing['P'],
  photoIds: readonly string[],
  firstCellIndex: number,
  isReplacingFirstCell: boolean,
): OldPlacing & { isBroken: boolean } {
  return runPlace(project, photoIds, firstCellIndex, isReplacingFirstCell);
}

/** previewSrc() of the old app, with its own LRU. */
export function createOldPreview(
  images: Map<string, unknown>,
): (photoId: string) => unknown {
  const code = cut('/* preview bitmaps (LRU) */', 'let raf=0;');
  // eslint-disable-next-line typescript/no-implied-eval, typescript/no-unsafe-call
  return new Function(
    'images',
    `const bmps = new Map(), draw = () => {};
    ${code}
    return previewSrc;`,
  )(images) as (photoId: string) => unknown;
}
