import { readFileSync } from 'node:fs';

const source = readFileSync(
  new URL('../../../../index.html', import.meta.url),
  'utf8',
);

/** The text of the old app from `start` up to, but not with, `end`. */
function cut(start: string, end: string): string {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw new Error(`Not in index.html: ${start}`);
  return source.slice(from, to);
}

export interface OldStyle {
  size: string;
  land: boolean;
  m: { t: number; r: number; b: number; l: number };
  gap: number;
  radius: number;
  bg: string;
  fit: string;
  bl: boolean;
}

export interface OldAdjustments {
  contrast: number;
  brightness: number;
  black: number;
  saturation: number;
  warmth: number;
  tint: number;
}

export interface OldCell {
  img: string | null;
  ox: number;
  oy: number;
  s: number;
  rot: number;
  fx: boolean;
  fy: boolean;
  fit: string;
}

interface OldApp {
  LAYOUTS: { id: string; n: string; c: number[][] }[];
  SIZES: {
    id: string;
    r: string;
    n: string;
    w: number;
    h: number;
    px?: number;
  }[];
  ADJ: [string, string, string][];
  BUILTINS: {
    id: string;
    name: string;
    layoutId: string;
    style: Partial<OldStyle>;
    adj: OldAdjustments;
    cells: unknown[];
  }[];
  ZERO: OldAdjustments;
  NEWSTYLE: () => OldStyle;
  migrate: (style: Partial<OldStyle>) => OldStyle;
  newCell: () => OldCell;
  FITDEF: {
    t: number;
    r: number;
    b: number;
    l: number;
    measured: boolean;
  };
  MAXS: number;
  MAXPX: number;
}

// Runs the declarations of the old app itself, so that no value is typed a second time.
const declarations = [
  cut('const clone=', 'const clamp='),
  cut('const grid=', 'const FRAME='),
  cut('const BUILTIN=', 'const BGS='),
  cut("const TK='collage", 'const uid='),
  cut('const fitOf=', 'const emptyLike='),
  cut('const NEWSTYLE=', 'const toast='),
  cut('const FITKEY=', 'function loadFit'),
].join('\n');

// eslint-disable-next-line typescript/no-implied-eval, typescript/no-unsafe-call
export const oldApp = new Function(
  `const P = undefined;\n${declarations}\nreturn { LAYOUTS, SIZES, ADJ, BUILTINS, ZERO, NEWSTYLE, migrate, newCell, FITDEF, MAXS, MAXPX };`,
)() as OldApp;
