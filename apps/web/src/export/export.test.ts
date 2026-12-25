import { afterEach, describe, expect, it, vi } from 'vitest';
import { NEUTRAL_ADJUSTMENTS } from '../domain/catalog.ts';
import type { Project, Sheet, SheetStyle } from '../domain/types.ts';
import { createFakeDom, type CanvasLog } from '../drawing/canvas.testing.ts';
import {
  everyScene,
  fillOldImages,
  images,
  photos,
  type Scene,
} from '../drawing/scenes.testing.ts';
import {
  createRandom,
  edgeStorage,
  everyStyle,
  getCanvasSize,
  loadOldGeometry,
  setOldProject,
} from '../geometry/cases.testing.ts';
import {
  toOldAdjustments,
  toOldSheet,
  toOldStyle,
} from '../geometry/oldDrawing.testing.ts';
import { OLD_APP_SOURCE } from '../geometry/oldSource.testing.ts';
import { getPrintArea } from '../geometry/sheetGeometry.ts';
import {
  exportSheet,
  getExportableSheets,
  getExportSizes,
  setJpegDpi,
  type ExportSize,
} from './exportSheet.ts';
import {
  canShareFiles,
  getExportFileName,
  getZipEntryName,
  saveFile,
  shareFiles,
} from './saveFile.ts';
import { createColorTestSheet, createEdgeTestSheet } from './testSheets.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const bytesOf = async (blob: Blob) => [
  ...new Uint8Array(await blob.arrayBuffer()),
];

describe('export sizes against the old list', () => {
  it('gives the same widths and texts', () => {
    const sizeSelect = { innerHTML: '', selectedIndex: 0, value: '' };
    const old = loadOldGeometry(OLD_APP_SOURCE, { sizeSelect });
    for (const style of everyStyle()) {
      setOldProject(old, style);
      old.sizeOptions();
      const options = [
        ...sizeSelect.innerHTML.matchAll(/value="(\d+)">([^<]+)</g),
      ];
      const sizes = getExportSizes(style);
      expect(sizes.map((s) => [String(s.widthCanvasPx), s.label])).toEqual(
        options.map(([, value, label]) => [value, label]),
      );
      expect(sizes.map((s) => s.fileDpi)).toEqual([300, 600]);
    }
  });
});

describe('JPEG dpi against the old code', () => {
  it('writes the same bytes, with and without a JFIF header', async () => {
    const old = loadOldGeometry(OLD_APP_SOURCE);
    const random = createRandom(5);
    for (let run = 0; run < 500; run++) {
      const bytes = Uint8Array.from({ length: 24 }, () =>
        Math.floor(random() * 256),
      );
      if (run % 2) bytes.set(new TextEncoder().encode('JFIF'), 6);
      const dpi = [72, 300, 600, 1200][run % 4];
      const file = new Blob([bytes], { type: 'image/jpeg' });
      const ours = await setJpegDpi(file, dpi);
      const theirs = await old.jfifDpi(file, dpi);
      expect(ours.type).toBe(theirs.type);
      expect(await bytesOf(ours)).toEqual(await bytesOf(theirs));
    }
  });
});

describe('file names against the old code', () => {
  it('uses the old stamp and numbers', () => {
    const old = loadOldGeometry(OLD_APP_SOURCE);
    for (const date of [
      new Date(2026, 0, 2, 3, 4),
      new Date(2026, 11, 31, 23, 59),
    ]) {
      vi.useFakeTimers({ now: date });
      // The fake Date must be the one that the old code gets.
      const stamp = loadOldGeometry(OLD_APP_SOURCE, { Date }).stamp();
      expect(getExportFileName(date, 'jpg')).toBe(`inlay-${stamp}.jpg`);
      expect(getExportFileName(date, 'png', 3)).toBe(`inlay-${stamp}-03.png`);
      expect(getExportFileName(date, 'zip')).toBe(`inlay-${stamp}.zip`);
    }
    expect(old.stamp()).toMatch(/^\d{8}-\d{4}$/);
    expect(getZipEntryName('jpg', 1)).toBe('inlay-01.jpg');
    expect(getZipEntryName('png', 24)).toBe('inlay-24.png');
  });
});

describe('getExportableSheets', () => {
  it('keeps the Sheets with a ready Photo', () => {
    const sheet = (id: string, photoId: string | null) =>
      ({ id, cells: [{ photoId }] }) as unknown as Sheet;
    const project = {
      sheets: [
        sheet('empty', null),
        sheet('ready', '0'),
        sheet('loading', '3'),
        sheet('gone', '4'),
      ],
    } as unknown as Project;
    expect(getExportableSheets(project, photos).map((s) => s.id)).toEqual([
      'ready',
    ]);
  });
});

describe('exportSheet', () => {
  const [scene] = everyScene(1);
  const size: ExportSize = {
    widthCanvasPx: 120,
    heightCanvasPx: 180,
    fileDpi: 600,
    label: '',
  };

  it.each([
    ['jpg', 'image/jpeg'],
    ['png', 'image/png'],
  ] as const)('makes a %s of the given size', async (format, type) => {
    const dom = createFakeDom();
    vi.stubGlobal('document', dom.document);
    const { file } = await exportSheet(
      { ...scene, adjustments: NEUTRAL_ADJUSTMENTS },
      { size, format },
    );
    expect(file.type).toBe(type);
    const page = dom.log.filter(([name]) => name === 'made1');
    expect(page.slice(0, 2)).toEqual([
      ['made1', 'width', 120],
      ['made1', 'height', 180],
    ]);
    // Freed after the file is made.
    expect(page.slice(-3)).toEqual([
      ['made1', 'toBlob', type, 0.95],
      ['made1', 'height', 1],
      ['made1', 'width', 1],
    ]);
  });
});

// The old color block runs adjustPixels on a canvas of its own.
const normalize = (log: CanvasLog) => {
  const names = [...new Set(log.map(([name]) => name))];
  return log.map(([name, ...rest]) => [names.indexOf(name), ...rest]);
};
const date = new Date('2026-03-04T05:06:07Z');
const FixedDate = class extends Date {
  constructor() {
    super(date.getTime());
  }
} as DateConstructor;

async function record(
  make: (dom: ReturnType<typeof createFakeDom>) => Promise<Blob>,
) {
  const dom = createFakeDom();
  vi.stubGlobal('document', dom.document);
  await make(dom);
  // The old code also makes its ghost and layer canvases when it loads.
  const used = dom.log.filter(([name]) =>
    dom.log.some(([n, m]) => n === name && m === 'getContext'),
  );
  return normalize(used);
}

function createExportCase(scene: Scene, n: number) {
  // Every third scene is borderless: random styles give it too seldom.
  const sheetStyle: SheetStyle =
    n % 3
      ? scene.sheetStyle
      : {
          ...scene.sheetStyle,
          paperSizeId: '4x6in',
          isBorderlessPrint: true,
          isLandscape: n % 2 === 0,
        };
  const sizeIndex = n % 2;
  const widthCanvasPx = 120 * (sizeIndex + 1);
  const size: ExportSize = {
    widthCanvasPx,
    heightCanvasPx: getCanvasSize(sheetStyle, widthCanvasPx).height,
    fileDpi: sizeIndex ? 600 : 300,
    label: '',
  };
  return {
    sheetStyle,
    size,
    format: n % 5 ? ('jpg' as const) : ('png' as const),
  };
}

function runOldSheetBlob(
  dom: ReturnType<typeof createFakeDom>,
  scene: Scene,
  size: ExportSize,
  format: 'jpg' | 'png',
) {
  const old = loadOldGeometry(OLD_APP_SOURCE, {
    document: dom.document,
    localStorage: edgeStorage(scene.edgeAllowance),
    exportFormat: format,
    sizeSelect: {
      innerHTML: '',
      selectedIndex: size.fileDpi === 600 ? 1 : 0,
      value: String(size.widthCanvasPx),
    },
    decodeImage: (id) => Promise.resolve(images.get(id as string)),
  });
  fillOldImages(old.images);
  for (const [id, photo] of old.images) Object.assign(photo, { blob: id });
  const sheet = toOldSheet(scene.sheet);
  old.setScene({
    project: {
      sheets: [sheet],
      cur: 0,
      style: toOldStyle(scene.sheetStyle),
      adj: toOldAdjustments(scene.adjustments),
    },
  } as Parameters<typeof old.setScene>[0]);
  return old.sheetBlob(sheet);
}

describe('exportSheet against the old sheetBlob()', () => {
  // Only the Preview fades Cells. The old code sets the value 1 here too.
  const withoutAlpha = (log: CanvasLog) =>
    log.filter(([, , property]) => property !== 'globalAlpha');

  it('makes the same canvas calls, with and without Borderless Print', async () => {
    let borderlessCount = 0;
    let n = 0;
    for (const scene of everyScene(300)) {
      const { sheetStyle, size, format } = createExportCase(scene, n++);
      const area = { width: size.widthCanvasPx, height: size.heightCanvasPx };
      if (getPrintArea(area, sheetStyle, scene.edgeAllowance))
        borderlessCount++;

      const theirs = await record((dom) =>
        runOldSheetBlob(dom, { ...scene, sheetStyle }, size, format),
      );
      const ours = await record(
        async () =>
          (await exportSheet({ ...scene, sheetStyle }, { size, format })).file,
      );
      expect(withoutAlpha(ours)).toEqual(withoutAlpha(theirs));
    }
    expect(borderlessCount).toBeGreaterThanOrEqual(100);
  }, 120_000);
});

describe('test sheets against the old code', () => {
  it('draws the same Edge Test Sheet', async () => {
    const ours = await record(() => createEdgeTestSheet());
    const theirs = await record((dom) =>
      loadOldGeometry(OLD_APP_SOURCE, {
        document: dom.document,
      }).testSheetBlob(),
    );
    expect(ours).toEqual(theirs);
    expect(ours.length).toBeGreaterThan(150);
  });

  it('draws the same Color Test Sheet', async () => {
    const adjustments = {
      contrast: 15,
      brightness: -3,
      blackPoint: 8,
      saturation: 12,
      warmth: 0,
      tint: -5,
    };
    const ours = await record(() =>
      createColorTestSheet('My Template', adjustments, date),
    );
    const theirs = await record((dom) => {
      const { blackPoint: black, ...rest } = adjustments;
      const old = loadOldGeometry(OLD_APP_SOURCE, {
        document: dom.document,
        templates: () => [
          { id: 'print4', name: 'My Template', adj: { ...rest, black } },
        ],
        Date: FixedDate,
      });
      setOldProject(old, everyStyle().next().value as SheetStyle);
      return old.colorSheetBlob();
    });
    expect(ours).toEqual(theirs);
    // The log holds every byte of the color block, so this is slow on a busy machine.
  }, 60_000);
});

describe('saveFile', () => {
  it('starts one download and frees the address later', () => {
    vi.useFakeTimers();
    const link = {
      href: '',
      download: '',
      click: vi.fn(),
      remove: vi.fn(),
    };
    vi.stubGlobal('document', {
      createElement: () => link,
      body: { append: vi.fn() },
    });
    const revoke = vi.spyOn(URL, 'revokeObjectURL');
    saveFile(new Blob(['x']), 'inlay-01.jpg');
    expect(link.download).toBe('inlay-01.jpg');
    expect(link.href).toMatch(/^blob:/);
    expect(link.click).toHaveBeenCalledOnce();
    expect(revoke).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(revoke).toHaveBeenCalledWith(link.href);
  });
});

describe('the system share dialog', () => {
  const abort = Object.assign(new Error('closed'), { name: 'AbortError' });

  it('asks the browser before it offers to share', () => {
    vi.stubGlobal('navigator', {});
    expect(canShareFiles()).toBe(false);
    vi.stubGlobal('navigator', { canShare: () => true });
    expect(canShareFiles()).toBe(true);
    vi.stubGlobal('navigator', {
      canShare: () => {
        throw new Error('no');
      },
    });
    expect(canShareFiles()).toBe(false);
  });

  it.each([
    ['shared', () => Promise.resolve()],
    ['canceled', () => Promise.reject(abort)],
    ['failed', () => Promise.reject(new Error('no'))],
  ] as const)('tells that the user %s', async (result, share) => {
    const spy = vi.fn(share);
    vi.stubGlobal('navigator', { share: spy });
    const promise = shareFiles([]);
    // Before any await, or the browser refuses to open the dialog.
    expect(spy).toHaveBeenCalledOnce();
    expect(await promise).toBe(result);
  });
});
