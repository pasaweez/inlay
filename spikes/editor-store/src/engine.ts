// A small copy of the old geometry, drawing, Preview loop, and gestures
// (index.html). The same for both options. It talks to the store only.
import type { Cell, EditorStore, Sheet } from './store/core';

export interface Photo {
  width: number;
  height: number;
  bitmap: ImageBitmap;
  thumbnail: HTMLImageElement;
}
export const photos = new Map<string, Photo>();
export const counters = {
  draws: 0,
  clampWrites: 0,
  pointerMoves: 0,
  stateReads: 0,
  staleReads: 0,
  reactBehind: 0,
};
interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const clampNumber = (v: number, a: number, b: number) =>
  v < a ? a : v > b ? b : v;
const ease = (t: number) => 1 - Math.pow(1 - clampNumber(t, 0, 1), 3);
export const snapZoom = (s: number) =>
  Math.abs(s - 1) < 0.04 ? 1 : Math.abs(s - 2) < 0.06 ? 2 : s;
export const currentSheet = (store: EditorStore) => {
  const { project } = store.getState();
  return project.sheets[project.currentSheetIndex];
};

const GRID_OF_4 = [
  [0, 0],
  [0.5, 0],
  [0, 0.5],
  [0.5, 0.5],
];
export function getCellRects(
  W: number,
  H: number,
  marginPercent: number,
  spacingPercent: number,
): Rect[] {
  const u = W / 100,
    g = spacingPercent * u,
    a = marginPercent * u - g / 2,
    aw = W - 2 * marginPercent * u + g,
    // Only the side margins move, so that a Margin change moves the Offset Limit.
    ay = 3.5 * u - g / 2,
    ah = H - 7 * u + g;
  return GRID_OF_4.map(([x, y]) => ({
    x: a + x * aw + g / 2,
    y: ay + y * ah + g / 2,
    w: Math.max(1, 0.5 * aw - g),
    h: Math.max(1, 0.5 * ah - g),
  }));
}

/** Pure. Gives the Draw Scale, the Offset Limit, and the clamped Cell. */
export function measure(cell: Cell, r: Rect) {
  const photo = cell.photoId ? photos.get(cell.photoId) : undefined;
  if (!photo) return null;
  const k = Math.max(r.w / photo.width, r.h / photo.height) * cell.zoomRatio,
    mx = Math.abs(photo.width * k - r.w) / (2 * r.w),
    my = Math.abs(photo.height * k - r.h) / (2 * r.h),
    x = clampNumber(cell.offsetXCellFraction, -mx, mx),
    y = clampNumber(cell.offsetYCellFraction, -my, my);
  const clamped =
    x === cell.offsetXCellFraction && y === cell.offsetYCellFraction
      ? cell
      : { ...cell, offsetXCellFraction: x, offsetYCellFraction: y };
  return { photo, k, mx, my, clamped };
}

interface View {
  ox: number;
  oy: number;
  k: number;
}
function drawCell(
  c: CanvasRenderingContext2D,
  r: Rect,
  image: CanvasImageSource,
  photo: Photo,
  v: View,
) {
  const iw = photo.width * v.k,
    ih = photo.height * v.k,
    cx = r.x + r.w / 2 + v.ox * r.w,
    cy = r.y + r.h / 2 + v.oy * r.h,
    x0 = Math.max(r.x, cx - iw / 2),
    x1 = Math.min(r.x + r.w, cx + iw / 2),
    y0 = Math.max(r.y, cy - ih / 2),
    y1 = Math.min(r.y + r.h, cy + ih / 2);
  if (x1 <= x0 || y1 <= y0) return;
  c.save();
  c.beginPath();
  c.roundRect(x0, y0, x1 - x0, y1 - y0, 0);
  c.clip();
  c.translate(cx, cy);
  c.imageSmoothingQuality = 'high';
  c.drawImage(image, -iw / 2, -ih / 2, iw, ih);
  c.restore();
}

export function drawThumbnail(
  canvas: HTMLCanvasElement,
  store: EditorStore,
  sheet: Sheet,
) {
  const { project } = store.getState(),
    c = canvas.getContext('2d')!;
  c.fillStyle = project.backgroundColor;
  c.fillRect(0, 0, canvas.width, canvas.height);
  const rects = getCellRects(
    canvas.width,
    canvas.height,
    project.marginPercent,
    project.spacingPercent,
  );
  const cells = sheet.cells.map((cell, i) => {
    const m = measure(cell, rects[i]);
    if (!m) return cell;
    drawCell(c, rects[i], m.photo.thumbnail, m.photo, {
      ox: m.clamped.offsetXCellFraction,
      oy: m.clamped.offsetYCellFraction,
      k: m.k,
    });
    return m.clamped;
  });
  if (cells.some((cell, i) => cell !== sheet.cells[i]))
    store.applyClampedSheet(sheet, { ...sheet, cells });
}

export function createEngine(canvas: HTMLCanvasElement, store: EditorStore) {
  const layer = document.createElement('canvas');
  let frame = 0,
    marginOverride: number | null = null,
    stretch: { dx: number; dy: number } | null = null,
    spring: { dx: number; dy: number; start: number } | null = null,
    guides: { axis: 'x' | 'y'; at: number }[] = [],
    guideAt = 0,
    lastGuides = '';

  const rects = () => {
    const { project } = store.getState();
    return getCellRects(
      canvas.width,
      canvas.height,
      marginOverride ?? project.marginPercent,
      project.spacingPercent,
    );
  };

  function render() {
    if (!currentSheet(store)) return false; // the scene is not loaded yet
    counters.draws++;
    const state = store.getState(),
      sheet = currentSheet(store),
      W = canvas.width,
      H = canvas.height,
      c = canvas.getContext('2d')!,
      now = performance.now(),
      R = rects(),
      selected = state.selectedCellIndex;
    let busy = false;
    c.fillStyle = state.project.backgroundColor;
    c.fillRect(0, 0, W, H);
    layer.width = W;
    layer.height = H;
    const lc = layer.getContext('2d', { willReadFrequently: true })!;
    lc.clearRect(0, 0, W, H);
    const cells = sheet.cells.map((cell, i) => {
      const m = measure(cell, R[i]);
      if (!m) return cell;
      const v = {
        ox: m.clamped.offsetXCellFraction,
        oy: m.clamped.offsetYCellFraction,
        k: m.k,
      };
      if (i === selected && stretch) {
        v.ox += stretch.dx;
        v.oy += stretch.dy;
      }
      if (i === selected && spring) {
        const left = 1 - ease((now - spring.start) / 300);
        v.ox += spring.dx * left;
        v.oy += spring.dy * left;
        if (left > 0) busy = true;
        else spring = null;
      }
      drawCell(lc, R[i], m.photo.bitmap, m.photo, v);
      return m.clamped;
    });
    c.drawImage(layer, 0, 0);
    const r = selected === null ? null : R[selected];
    if (r) {
      const t = ease((now - state.selectedAtMs) / 160);
      if (t < 1) busy = true;
      c.save();
      c.globalAlpha = t;
      c.beginPath();
      c.rect(r.x, r.y, r.w, r.h);
      c.lineWidth = W * 0.009;
      c.strokeStyle = 'rgba(0,0,0,.35)';
      c.stroke();
      c.lineWidth = W * 0.0045;
      c.strokeStyle = '#fff';
      c.stroke();
      c.restore();
      if (guides.length) {
        const alpha = ease((now - guideAt) / 120);
        if (alpha < 1) busy = true;
        c.save();
        c.globalAlpha = alpha;
        c.setLineDash([W * 0.014, W * 0.01]);
        c.strokeStyle = '#ff6a3d';
        c.lineWidth = Math.max(1.5, W * 0.003);
        for (const g of guides) {
          c.beginPath();
          if (g.axis === 'x') {
            c.moveTo(g.at, r.y);
            c.lineTo(g.at, r.y + r.h);
          } else {
            c.moveTo(r.x, g.at);
            c.lineTo(r.x + r.w, g.at);
          }
          c.stroke();
        }
        c.restore();
      }
    }
    // Drawing reads. The store gets the clamp as a separate write.
    if (cells.some((cell, i) => cell !== sheet.cells[i])) {
      counters.clampWrites++;
      store.applyClampedSheet(sheet, { ...sheet, cells });
    }
    return busy;
  }

  function requestDraw() {
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      if (render()) requestDraw();
    });
  }

  function changeSelectedCell(changes: Partial<Cell>) {
    const index = store.getState().selectedCellIndex!;
    store.changeProject((project) => ({
      ...project,
      sheets: project.sheets.map((sheet, s) =>
        s !== project.currentSheetIndex
          ? sheet
          : {
              ...sheet,
              cells: sheet.cells.map((cell, i) =>
                i === index ? { ...cell, ...changes } : cell,
              ),
            },
      ),
    }));
    // getState() must hold the new value at once, in the middle of a drag.
    const read = currentSheet(store).cells[index];
    counters.stateReads++;
    for (const key of Object.keys(changes) as (keyof Cell)[])
      if (read[key] !== changes[key]) counters.staleReads++;
    if (window.renderedState && window.renderedState !== store.getState())
      counters.reactBehind++;
  }

  function setZoom(zoomRatio: number) {
    const index = store.getState().selectedCellIndex!;
    const cell = currentSheet(store).cells[index];
    const next = { ...cell, zoomRatio: snapZoom(zoomRatio) };
    const m = measure(next, rects()[index])!;
    changeSelectedCell(m.clamped);
    requestDraw();
  }

  function snapAxis(
    raw: number,
    limit: number,
    threshold: number,
    start: number,
    size: number,
    axis: 'x' | 'y',
  ) {
    const targets = [[0, start + size / 2]];
    if (limit > 1e-4) {
      targets.push([limit, start], [-limit, start + size]);
      if (1 / 6 < limit)
        targets.push(
          [1 / 6, start + (size * 2) / 3],
          [-1 / 6, start + size / 3],
        );
    }
    let best: { value: number; at: number; distance: number } | null = null;
    for (const [value, at] of targets) {
      const distance = Math.abs(raw - value);
      if (distance <= threshold && (!best || distance < best.distance))
        best = { value, at, distance };
    }
    if (!best) return clampNumber(raw, -limit, limit);
    guides.push({ axis, at: best.at });
    return best.value;
  }

  let drag: {
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    rx: number;
    ry: number;
    moved: boolean;
  } | null = null;
  const toPoint = (e: PointerEvent) => {
    const b = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - b.left) * canvas.width) / b.width,
      y: ((e.clientY - b.top) * canvas.height) / b.height,
    };
  };
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    const p = toPoint(e),
      index = rects().findIndex(
        (r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h,
      );
    if (index < 0) return;
    const cell = currentSheet(store).cells[index];
    if (index !== store.getState().selectedCellIndex) select(index);
    drag = {
      startX: p.x,
      startY: p.y,
      lastX: p.x,
      lastY: p.y,
      rx: cell.offsetXCellFraction,
      ry: cell.offsetYCellFraction,
      moved: false,
    };
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    counters.pointerMoves++;
    const p = toPoint(e),
      index = store.getState().selectedCellIndex!,
      r = rects()[index];
    drag.rx += (p.x - drag.lastX) / r.w;
    drag.ry += (p.y - drag.lastY) / r.h;
    drag.lastX = p.x;
    drag.lastY = p.y;
    if (Math.hypot(p.x - drag.startX, p.y - drag.startY) > 6) drag.moved = true;
    if (!drag.moved) return;
    const m = measure(currentSheet(store).cells[index], r)!,
      threshold = (6 * canvas.width) / canvas.getBoundingClientRect().width;
    guides = [];
    const x = snapAxis(drag.rx, m.mx, threshold / r.w, r.x, r.w, 'x'),
      y = snapAxis(drag.ry, m.my, threshold / r.h, r.y, r.h, 'y');
    const rubber = (difference: number) =>
      difference
        ? Math.sign(difference) *
          (1 - 1 / (Math.abs(difference) * 0.55 + 1)) *
          0.5
        : 0;
    const dx = rubber(drag.rx - x),
      dy = rubber(drag.ry - y);
    stretch = dx || dy ? { dx, dy } : null;
    const signature = guides.map((g) => g.axis + Math.round(g.at)).join();
    if (signature !== lastGuides) guideAt = performance.now();
    lastGuides = signature;
    changeSelectedCell({ offsetXCellFraction: x, offsetYCellFraction: y });
    requestDraw();
  };
  canvas.onpointerup = canvas.onpointercancel = () => {
    if (!drag) return;
    if (stretch) spring = { ...stretch, start: performance.now() };
    stretch = null;
    if (drag.moved) store.commitChange();
    drag = null;
    guides = [];
    requestDraw();
  };

  function select(index: number) {
    store.changeUi({
      selectedCellIndex: index,
      selectedAtMs: performance.now(),
      isEditingPhoto: true,
    });
    requestDraw();
  }

  return {
    requestDraw,
    setZoom,
    select,
    /** For the clamp check. It moves the rects, as a moving Cell does, with no store change. */
    setMarginOverride(percent: number | null) {
      marginOverride = percent;
      requestDraw();
    },
  };
}
export type Engine = ReturnType<typeof createEngine>;
