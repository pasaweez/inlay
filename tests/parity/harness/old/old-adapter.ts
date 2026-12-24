import type { Page } from '@playwright/test';
import type { AppAdapter, HookAnswer, TestHook } from '../app-adapter.ts';

declare global {
  interface Window {
    /** The old app already owns `window.__inlay`, so its translated hook needs another name. */
    inlayTest?: TestHook;
    __claudeSaves?: { fileName: string; data: Blob }[];
  }
}

// The stored paper ids differ from the real sizes for two papers.
const PAPER_SIZE_IDS = {
  '4x6': '4x6in',
  '5x7': '5x7in',
  '3x4': '6x8in',
  '4x5': '8x10in',
  sq: '6x6in',
  a4: 'a4',
  story: 'story',
};

// Runs inside the page: translates the old test hook into the glossary names of TestHook.
function installOldHook(paperSizeIds: Record<string, string>) {
  /* eslint-disable */
  const old = () => (window as any).__inlay;
  const stored = () =>
    new Promise<any>((resolve) => {
      const open = indexedDB.open('collage', 1);
      open.onsuccess = () => {
        const get = open.result
          .transaction('kv')
          .objectStore('kv')
          .get('project');
        get.onsuccess = () => (open.result.close(), resolve(get.result));
      };
    });
  const hook = {
    isReady: () => Boolean(old() && old().hi >= 0),
    isBusy: () =>
      [...old().images.values()].some(
        (image: any) =>
          image.status !== 'ready' || (image.timg && !image.timg.complete),
      ),
    isShowingToastOrProgress: () =>
      Boolean(document.querySelector('.toast.on, .chip.on')),
    hasUnsavedChanges: async () => {
      const { sheets, cur, style, adj } = old().P;
      const saved = await stored();
      return (
        !saved ||
        JSON.stringify(saved) !==
          JSON.stringify({ version: 4, sheets, cur, style, adj })
      );
    },
    readProject: () => {
      const project = old().P;
      const numbers = new Map<string, number>();
      const numberOf = (id: string | null) => {
        if (!id) return null;
        if (!numbers.has(id)) numbers.set(id, numbers.size);
        return numbers.get(id)!;
      };
      const { m, gap, radius, bg, size, land, fit, bl } = project.style;
      const { contrast, brightness, black, saturation, warmth, tint } =
        project.adj;
      return {
        currentSheetIndex: project.cur,
        sheets: project.sheets.map((sheet: any) => ({
          layoutId: sheet.layoutId,
          cells: sheet.cells.map((cell: any) => ({
            photoNumber: numberOf(cell.img),
            offsetXCellFraction: cell.ox,
            offsetYCellFraction: cell.oy,
            zoomRatio: cell.s,
            rotationDeg: cell.rot,
            isFlippedHorizontally: cell.fx,
            isFlippedVertically: cell.fy,
            fitMode: cell.fit,
          })),
        })),
        sheetStyle: {
          marginPercent: { top: m.t, right: m.r, bottom: m.b, left: m.l },
          spacingPercent: gap,
          cornerRadiusPercent: radius,
          backgroundColor: bg,
          paperSizeId: paperSizeIds[size],
          isLandscape: land,
          defaultFitMode: fit,
          isBorderlessPrint: bl,
        },
        adjustments: {
          contrast,
          brightness,
          blackPoint: black,
          saturation,
          warmth,
          tint,
        },
      };
    },
    readPhotos: () =>
      [...old().images.values()].map((image: any) => ({
        fileName: image.name,
        sizePhotoPx: { width: image.w, height: image.h },
      })),
    readSelectedCellIndex: () => (old().sel < 0 ? null : old().sel),
    readSnapGuideCount: () => old().guides.length,
    readCellRectsCssPx: () => {
      const canvas = old().cv as HTMLCanvasElement;
      const bounds = canvas.getBoundingClientRect();
      const scale = bounds.width / canvas.width;
      return old()
        .cellRects(canvas.width, canvas.height)
        .map((cell: any) => ({
          x: bounds.x + cell.x * scale,
          y: bounds.y + cell.y * scale,
          width: cell.w * scale,
          height: cell.h * scale,
        }));
    },
  };
  (window as any).inlayTest = hook;
}

// The old app saves only through the download feature of Claude, so the test stands in for it.
function installClaudeDownloads() {
  window.__claudeSaves = [];
  Object.assign(window, {
    claude: {
      use: async () => ({
        save: async ({ filename, data }: { filename: string; data: Blob }) => {
          window.__claudeSaves?.push({ fileName: filename, data });
        },
      }),
    },
  });
}

export const oldAdapter: AppAdapter = {
  name: 'old',
  async prepare(page) {
    await page.addInitScript(installClaudeDownloads);
    await page.addInitScript(installOldHook, PAPER_SIZE_IDS);
  },
  async call<Method extends keyof TestHook>(
    page: Page,
    method: Method,
  ): Promise<HookAnswer<Method>> {
    const result = await page.evaluate(
      async (name) => (await window.inlayTest?.[name]()) as unknown,
      method,
    );
    return result as HookAnswer<Method>;
  },
  async captureSavedFile(page, action) {
    const before = await page.evaluate(() => window.__claudeSaves?.length ?? 0);
    await action();
    await page.waitForFunction(
      (count) => (window.__claudeSaves?.length ?? 0) > count,
      before,
    );
    const saved = await page.evaluate(async () => {
      const all = window.__claudeSaves ?? [];
      const last = all[all.length - 1]!;
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () =>
          resolve((reader.result as string).split(',')[1] ?? '');
        reader.readAsDataURL(last.data);
      });
      return { count: all.length, fileName: last.fileName, base64 };
    });
    if (saved.count !== before + 1)
      throw new Error(`Expected one saved file, got ${saved.count - before}`);
    return {
      fileName: saved.fileName,
      bytes: Buffer.from(saved.base64, 'base64'),
    };
  },
};
