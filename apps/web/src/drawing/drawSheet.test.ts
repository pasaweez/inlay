import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  edgeStorage,
  getCanvasSize,
  loadOldGeometry,
} from '../geometry/cases.testing.ts';
import {
  toOldAdjustments,
  toOldSheet,
  toOldStyle,
} from '../geometry/oldDrawing.testing.ts';
import { OLD_APP_SOURCE } from '../geometry/oldSource.testing.ts';
import { getPrintArea } from '../geometry/sheetGeometry.ts';
import { createFakeDom, type CanvasLog } from './canvas.testing.ts';
import { drawSheet } from './drawSheet.ts';
import {
  everyScene,
  fillOldImages,
  images,
  type Scene,
} from './scenes.testing.ts';

const dom = createFakeDom();
const NO_LEVELS = {
  contrast: 0,
  brightness: 0,
  blackPoint: 0,
  saturation: 0,
  warmth: 0,
  tint: 0,
};
beforeAll(() => vi.stubGlobal('document', dom.document));
afterAll(() => vi.unstubAllGlobals());

// The made canvases are numbered across old and new, so compare them by role.
function normalize(log: CanvasLog): CanvasLog {
  const layer = log.find(([name]) => String(name).startsWith('made'))?.[0];
  return (
    log
      .map(([name, ...rest]) => [name === layer ? 'layer' : name, ...rest])
      // Only the Preview fades Cells. The old code sets the value 1 here too.
      .filter(([, method, key]) => !(method === 'set' && key === 'globalAlpha'))
  );
}

function drawOld(scene: Scene, width: number, isExport: boolean) {
  const old = loadOldGeometry(OLD_APP_SOURCE, {
    document: dom.document,
    localStorage: edgeStorage(scene.edgeAllowance),
  });
  fillOldImages(old.images);
  const size = getCanvasSize(scene.sheetStyle, width);
  const canvas = dom.createCanvas('target');
  Object.assign(canvas, size);
  const sheet = toOldSheet(scene.sheet);
  old.setScene({
    project: {
      sheets: [sheet],
      cur: 0,
      style: toOldStyle(scene.sheetStyle),
      adj: toOldAdjustments(scene.adjustments),
    },
    selectedCellIndex: -1,
    selectedAtMs: 0,
    isSwapMode: false,
    isShowingOriginal: false,
    guides: [],
    guidesShownAtMs: 0,
    stretch: null,
  });
  dom.log.length = 0;
  old.renderSheet(canvas, sheet, {
    preview: false,
    src: (id: string) => images.get(id) ?? null,
    frame: isExport ? old.printFrame(size.width, size.height, undefined) : null,
  });
  return { log: normalize([...dom.log]), sheet };
}

describe('drawSheet against the old renderSheet', () => {
  it.each([
    ['thumbnail', 68, false],
    ['overview', 160, false],
    ['export', 1200, true],
  ] as const)(
    'makes the same canvas calls and Offsets: %s',
    (_name, width, isExport) => {
      for (const scene of everyScene(600)) {
        // Do the pixel arithmetic only on the small canvases: the log holds each byte.
        if (width > 160)
          scene.adjustments = { ...scene.adjustments, ...NO_LEVELS };
        const expected = drawOld(scene, width, isExport);
        const size = getCanvasSize(scene.sheetStyle, width);
        const canvas = dom.createCanvas('target');
        Object.assign(canvas, size);
        Object.freeze(scene.sheet.cells);
        scene.sheet.cells.forEach(Object.freeze);
        dom.log.length = 0;
        const drawn = drawSheet(
          canvas as unknown as HTMLCanvasElement,
          scene,
          isExport
            ? getPrintArea(size, scene.sheetStyle, scene.edgeAllowance)
            : null,
        );
        expect(normalize([...dom.log])).toEqual(expected.log);
        expect(toOldSheet(drawn)).toEqual(expected.sheet);
      }
    },
    60_000,
  );
});
