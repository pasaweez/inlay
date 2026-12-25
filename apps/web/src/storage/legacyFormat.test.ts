import { describe, expect, it, vi } from 'vitest';
import { createCell, createProject, createSheet } from '../domain/project.ts';
import {
  isSavedAsBlob,
  readSavedEdgeAllowance,
  readSavedPhoto,
  readSavedProject,
  readSavedSheetStyle,
  readSavedTemplate,
  toSavedEdgeAllowance,
  toSavedPhoto,
  toSavedProject,
  toSavedTemplate,
} from './legacyFormat.ts';
import { createMemoryStorage, createOldStorageApp } from './oldApp.testing.ts';

const STYLES: unknown[] = [
  undefined,
  null,
  {},
  { pad: 5 },
  { pad: 0 },
  { pad: null },
  { m: { t: 1, r: 2, b: 3, l: 4 }, pad: 9, mMode: 'all' },
  { m: { t: 1 } },
  { m: null, pad: 2 },
  { m: 0 },
  ...['4x6', '5x7', '3x4', '4x5', 'sq', 'a4', 'story', 'zzz', 5, null].map(
    (size) => ({ size }),
  ),
  { land: 1, bl: 'yes', fit: 'x' },
  { land: 0, bl: '', fit: 'fit' },
  { gap: null, radius: '2', bg: '"><img src=x>' },
  { gap: 2.5, radius: 3, bg: '#000000', size: 'a4', land: true, bl: true },
];

function readStyleWithNewCode(style: unknown) {
  const template = readSavedTemplate({ name: 'n', layoutId: 'g4', style })!;
  return (toSavedTemplate(template) as { style: unknown }).style;
}

describe('Sheet Style', () => {
  const old = createOldStorageApp();

  it.each(STYLES)('reads %j as the old migrate() does', (style) => {
    expect(JSON.stringify(readStyleWithNewCode(style))).toBe(
      JSON.stringify(old.migrate(style)),
    );
  });

  // Only a damaged record. Both apps then draw no Margin, but the new app writes {} and not 7.
  it('loses a Margin that is not an object', () => {
    expect(old.migrate({ m: 7 }).m).toBe(7);
    expect(readStyleWithNewCode({ m: 7 })).toMatchObject({ m: {} });
  });

  // Text is needed by the Frame tab. The old app drew a number as no color.
  it.each([5, null, {}])('takes white for the Background %j', (bg) => {
    expect(readSavedSheetStyle({ bg }).backgroundColor).toBe('#ffffff');
  });

  it('puts each old field under its new name', () => {
    expect(
      readSavedSheetStyle({
        gap: 1,
        radius: 2,
        bg: '#123456',
        m: { t: 3, r: 4, b: 5, l: 6 },
        size: '3x4',
        land: true,
        fit: 'fit',
        bl: true,
      }),
    ).toStrictEqual({
      paperSizeId: '6x8in',
      isLandscape: true,
      marginPercent: { top: 3, right: 4, bottom: 5, left: 6 },
      spacingPercent: 1,
      cornerRadiusPercent: 2,
      backgroundColor: '#123456',
      defaultFitMode: 'fit',
      isBorderlessPrint: true,
    });
  });
});

const savedCell = (img: string | null, fit?: string) => ({
  img,
  ox: 0.1,
  oy: -0.2,
  s: 2,
  rot: 90,
  fx: true,
  fy: false,
  ...(fit === undefined ? {} : { fit }),
});
const savedSheet = (id: string) => ({
  id,
  layoutId: 'h2',
  cells: [savedCell('a', 'fit'), savedCell(null)],
});
const PHOTO_RECORDS: [string, unknown][] = [
  ['a', { w: 3, h: 2, name: 'a.jpg', thumb: 't', buf: new ArrayBuffer(1) }],
];
const PROJECTS: unknown[] = [
  {
    version: 4,
    sheets: [savedSheet('s1'), savedSheet('s2')],
    cur: 1,
    style: { size: 'a4' },
    adj: {
      contrast: 1,
      brightness: 2,
      black: 3,
      saturation: 4,
      warmth: 5,
      tint: 6,
    },
  },
  { sheets: [savedSheet('s1')] },
  { sheets: [savedSheet('s1')], cur: 9, adj: { black: -8 }, style: { pad: 1 } },
  { sheets: [savedSheet('s1')], cur: -3, adj: null },
  { sheets: [{ id: 's1', layoutId: 'one', cells: [savedCell('a', 'zzz')] }] },
  { sheets: [{ id: 's1', layoutId: 'gone', cells: [] }] },
];
const BROKEN_PROJECTS: unknown[] = [
  undefined,
  null,
  {},
  { sheets: [] },
  { sheets: [{ id: 's1' }] },
];

async function bootAndSave(project: unknown) {
  const old = createOldStorageApp({ project, photoRecords: PHOTO_RECORDS });
  await old.boot();
  vi.useFakeTimers();
  old.persist();
  await vi.advanceTimersByTimeAsync(500);
  vi.useRealTimers();
  return old.puts[0][2];
}

describe('Project', () => {
  it('reads and writes as the old app loads and saves', async () => {
    for (const saved of PROJECTS) {
      const written = toSavedProject(readSavedProject(saved)!);
      expect(JSON.stringify(written)).toBe(
        JSON.stringify(await bootAndSave(saved)),
      );
    }
  });

  it('gives nothing for a record that the old app does not load', async () => {
    const newProject = createOldStorageApp().P;
    for (const saved of BROKEN_PROJECTS) {
      expect(readSavedProject(saved)).toBeNull();
      const old = createOldStorageApp({ project: saved });
      await old.boot();
      expect({ ...old.P, sheets: [] }).toStrictEqual({
        ...newProject,
        sheets: [],
      });
    }
  });

  it('writes a Project that the old app loads without a change', async () => {
    const project = {
      ...createProject(),
      sheets: [
        createSheet('g4', 'fill'),
        {
          id: 's2',
          layoutId: 'one' as const,
          cells: [{ ...createCell('fit'), photoId: 'a', zoomRatio: 3 }],
        },
      ],
      currentSheetIndex: 1,
    };
    const written = toSavedProject(project);
    expect(JSON.stringify(await bootAndSave(written))).toBe(
      JSON.stringify(written),
    );
    expect(readSavedProject(written)).toStrictEqual(project);
  });
});

describe('Edge Allowance', () => {
  const sides = { t: 1, r: 2, b: 3, l: 4 };
  const STORED = [
    null,
    'no json',
    'null',
    '{}',
    JSON.stringify({ v: 1, ...sides, measured: true, at: 'x' }),
    JSON.stringify({ v: 1, ...sides }),
    JSON.stringify({ v: 2, ...sides }),
    JSON.stringify({ v: 1, t: 1, r: 2, b: 3 }),
    JSON.stringify({ v: 1, ...sides, t: '2.5', r: null }),
    JSON.stringify({ v: 1, ...sides, t: 'a' }),
  ];

  it.each(STORED)('reads %s as the old loadFit() does', (stored) => {
    const storage = createMemoryStorage(
      stored === null ? {} : { 'collage.printfit.v1': stored },
    );
    const old = createOldStorageApp({ localStorage: storage }).loadFit();
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(stored ?? 'null');
    } catch {
      // Not JSON: loadEdgeAllowance() gives null then.
    }
    expect(readSavedEdgeAllowance(parsed)).toStrictEqual({
      sidesMm: {
        top: Number(old.t),
        right: Number(old.r),
        bottom: Number(old.b),
        left: Number(old.l),
      },
      isMeasured: old.measured,
    });
  });

  it('writes the text of the old app', () => {
    const old = createOldStorageApp();
    const before = Date.now();
    old.saveFit({ t: 1, r: 2.5, b: 3, l: 4 });
    const text = old.localStorage.getItem('collage.printfit.v1')!;
    const { at } = JSON.parse(text) as { at: string };
    expect(Date.parse(at)).toBeGreaterThanOrEqual(before);
    const written = toSavedEdgeAllowance(
      { sidesMm: { top: 1, right: 2.5, bottom: 3, left: 4 }, isMeasured: true },
      new Date(at),
    );
    expect(JSON.stringify(written)).toBe(text);
  });
});

describe('Photo record', () => {
  const bytes = new Uint8Array([1, 2, 3]);
  const jpeg = new Blob([bytes], { type: 'image/jpeg' });
  const meta = { w: 30, h: 20, name: 'a.jpg', thumb: 'data:t' };
  const RECORDS: [string, Record<string, unknown>][] = [
    ['buf', { ...meta, buf: bytes.buffer, type: 'image/png' }],
    ['no type', { ...meta, buf: bytes.buffer }],
    ['blob', { ...meta, blob: jpeg }],
    ['empty blob', { ...meta, blob: new Blob([]) }],
    ['empty blob and buf', { ...meta, blob: new Blob([]), buf: bytes.buffer }],
    ['thumbnail only', meta],
  ];

  it('reads each old form as the loader does, and saves the same ones again', async () => {
    const old = createOldStorageApp({
      project: { sheets: [savedSheet('s1')] },
      photoRecords: RECORDS,
    });
    await old.boot();
    for (const [id, record] of RECORDS) {
      const expected = old.images.get(id)!;
      const photo = readSavedPhoto(id, record);
      const expectedFile = expected.blob as Blob | null;
      expect(photo).toStrictEqual({
        id,
        fileName: expected.name,
        status: 'ready',
        sizePhotoPx: { width: expected.w, height: expected.h },
        file: photo.file,
        thumbnailUrl: expected.thumb,
      });
      expect(photo.file?.type).toBe(expectedFile?.type);
      expect(await photo.file?.arrayBuffer()).toStrictEqual(
        await expectedFile?.arrayBuffer(),
      );
    }
    expect(
      RECORDS.filter(([, r]) => isSavedAsBlob(r)).map(([id]) => id),
    ).toStrictEqual(old.resavedPhotoIds);
  });

  it('writes the record of the old app, with an ArrayBuffer', async () => {
    const old = createOldStorageApp();
    await old.storeImg('a', { ...meta, blob: jpeg });
    const written = await toSavedPhoto(
      readSavedPhoto('a', { ...meta, blob: jpeg }),
    );
    expect(written).toStrictEqual(old.puts[0][2]);
    expect(Object.keys(written as object)).toStrictEqual(
      Object.keys(old.puts[0][2] as object),
    );
    expect((written as { buf: unknown }).buf).toBeInstanceOf(ArrayBuffer);
  });
});
