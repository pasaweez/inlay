// Runs the storage and Template code of the old app, cut from index.html, with the browser replaced.
import { readFileSync } from 'node:fs';

const source = readFileSync(
  new URL('../../../../index.html', import.meta.url),
  'utf8',
);

/** The text of the old app from `start` up to, but not with, `end`. */
export function cut(start: string, end: string): string {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw new Error(`Not in index.html: ${start}`);
  return source.slice(from, to);
}

export function createMemoryStorage(items: Record<string, string> = {}) {
  const map = new Map(Object.entries(items));
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, String(value)),
    removeItem: (key: string) => void map.delete(key),
  };
}

export type OldTemplate = Record<string, unknown> & {
  id: string;
  builtin?: boolean;
  edited?: boolean;
};

export interface OldStorageApp {
  P: Record<string, unknown>;
  images: Map<string, Record<string, unknown>>;
  migrate(style: unknown): Record<string, unknown>;
  boot(): Promise<void>;
  persist(): void;
  allT(): OldTemplate[];
  loadT(): OldTemplate[];
  tplFromSheet(name: string, id?: string): OldTemplate;
  putT(template: unknown): boolean;
  dropT(template: unknown): boolean;
  applyT(template: unknown): void;
  importFile(text: string): Promise<void>;
  exportFile(): Blob;
  loadFit(): Record<string, unknown>;
  saveFit(sides: Record<string, number>): void;
  storeImg(photoId: string, photo: unknown): Promise<void>;
}

export interface OldEnvironment {
  localStorage: ReturnType<typeof createMemoryStorage>;
  project?: unknown;
  photoRecords?: [string, unknown][];
  puts: [string, string, unknown][];
  toasts: string[];
  resavedPhotoIds: string[];
}

export function createOldStorageApp(
  options: Partial<OldEnvironment> = {},
): OldStorageApp & OldEnvironment {
  const environment: OldEnvironment = {
    localStorage: createMemoryStorage(),
    puts: [],
    toasts: [],
    resavedPhotoIds: [],
    ...options,
  };
  const declarations = [
    cut('const grid=', 'const FRAME='),
    cut('const BUILTIN=', 'const BGS='),
    cut("const TK='collage", 'let MM='),
    cut('const fitOf=', 'const toast='),
    cut('const FITKEY=', 'const blOn='),
    cut('let saveT=0', '/* geometry */'),
    cut('/* templates */', 'const tplSub='),
    cut('function applyT(t)', "$('#tpls').onclick"),
    cut("$('#tplExport').onclick=", "$('#tplImport').onclick="),
    cut("$('#tplFile').onchange=", '/* export */'),
  ].join('\n');
  const storeImg = cut('async function storeImg', 'function makeTimg');
  const saveFit = cut(
    'localStorage.setItem(FITKEY,',
    '}catch(e){toast("Couldn\'t save the edge',
  );
  const boot = cut('  if(ok){try{', '  commit(); ui(); draw(); if(document');
  // eslint-disable-next-line typescript/no-implied-eval, typescript/no-unsafe-call
  const create = new Function(
    'environment',
    `const {localStorage, puts, toasts, resavedPhotoIds} = environment;
    let P, sel = -1, savedBlob;
    const images = new Map(), elements = {};
    const DB = {
      put: async (...args) => void puts.push(args),
      get: async () => environment.project,
      all: async () => environment.photoRecords ?? [],
    };
    const $ = (name) => (elements[name] ??= {});
    const sh = () => P.sheets[P.cur];
    const toast = (message) => toasts.push(message);
    const commit = () => {}, ui = () => {}, draw = () => {}, tplList = () => {}, makeTimg = () => {};
    const saveBlob = (blob) => (savedBlob = blob);
    ${declarations}
    P = {sheets: [newSheet('g4')], cur: 0, style: NEWSTYLE(), adj: {...ZERO}};
    return {
      get P() { return P }, set P(value) { P = value },
      images, migrate, persist, allT, loadT, tplFromSheet, putT, dropT, applyT, loadFit,
      async boot() {
        const ok = true;
        const storeImg = (photoId) => resavedPhotoIds.push(photoId);
        ${boot}
      },
      storeImg: (() => { ${storeImg}; return storeImg })(),
      saveFit(EF) { ${saveFit} },
      importFile: (text) => $('#tplFile').onchange({target: {files: [{text: async () => text}]}}),
      exportFile() { $('#tplExport').onclick(); return savedBlob },
    };`,
  ) as (value: OldEnvironment) => OldStorageApp;
  return Object.defineProperties(
    create(environment),
    Object.getOwnPropertyDescriptors(environment),
  ) as OldStorageApp & OldEnvironment;
}
