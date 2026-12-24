// The React parts that listen. The same files for both options.
import {
  Profiler,
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createEngine, drawThumbnail, type Engine } from './engine';
import type { EditorState, EditorStore, UseEditorState } from './store/core';

export interface Editor {
  store: EditorStore;
  useEditorState: UseEditorState;
  engine: Engine | null;
}
const EditorContext = createContext<Editor | null>(null);
const useEditor = () => useContext(EditorContext)!;
function countRender(part: string) {
  window.renderCounts[part] = (window.renderCounts[part] ?? 0) + 1;
}

const zoomPercent = (s: EditorState) =>
  s.selectedCellIndex === null
    ? 100
    : Math.round(
        s.project.sheets[s.project.currentSheetIndex].cells[s.selectedCellIndex]
          .zoomRatio * 100,
      );

function TopBar() {
  const { store, useEditorState } = useEditor();
  const canUndo = useEditorState((s) => s.canUndo);
  const canRedo = useEditorState((s) => s.canRedo);
  const isEditingPhoto = useEditorState((s) => s.isEditingPhoto);
  countRender('TopBar');
  return (
    <header>
      <b>{isEditingPhoto ? 'Photo' : 'Inlay'}</b>
      <button disabled={!canUndo} onClick={store.undo}>
        Undo
      </button>
      <button disabled={!canRedo} onClick={store.redo}>
        Redo
      </button>
    </header>
  );
}

function ToolKeys() {
  const { useEditorState } = useEditor();
  const zoom = useEditorState(zoomPercent);
  countRender('ToolKeys');
  return (
    <div className="keys">
      <button aria-pressed>
        Zoom <small>{zoom}%</small>
      </button>
      {['Fit', 'Center', 'Align', 'Swap'].map((name) => (
        <button key={name}>{name}</button>
      ))}
    </div>
  );
}

const MIN = 100,
  MAX = 600,
  CSS_PX_PER_VALUE = 1.4;
function Ruler() {
  const editor = useEditor();
  const value = editor.useEditorState(zoomPercent);
  const element = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const motion = useRef<{ x: number; value: number } | null>(null);
  const paint = useRef(createRulerPainter());
  useLayoutEffect(() => {
    paint.current(element.current!, canvas.current!, value);
  }, [value]);
  countRender('Ruler');
  return (
    <div
      className="ruler"
      ref={element}
      role="slider"
      aria-label="Zoom"
      aria-valuemin={MIN}
      aria-valuemax={MAX}
      aria-valuenow={value}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        motion.current = { x: e.clientX, value };
      }}
      onPointerMove={(e) => {
        const start = motion.current;
        if (!start) return;
        const raw = start.value - (e.clientX - start.x) / CSS_PX_PER_VALUE;
        const next = Math.round(Math.min(MAX, Math.max(MIN, raw)));
        editor.engine!.setZoom(next / 100);
        paint.current(element.current!, canvas.current!, raw);
      }}
      onPointerUp={() => {
        motion.current = null;
        editor.store.commitChange();
      }}
    >
      <canvas ref={canvas} aria-hidden="true" />
      <span className="needle" />
      <span className="bubble">{value}%</span>
    </div>
  );
}

/** The tick painting of the old Ruler, with its wake. */
function createRulerPainter() {
  const wake = new Map<number, number>();
  let last: number | null = null,
    request = 0,
    color = '';
  return function paint(
    element: HTMLElement,
    canvas: HTMLCanvasElement,
    position: number,
  ) {
    const W = element.clientWidth,
      H = element.clientHeight,
      dpr = devicePixelRatio;
    if (canvas.width !== Math.round(W * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    const g = canvas.getContext('2d')!,
      tick = 5,
      now = performance.now();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    color ||= getComputedStyle(element).color;
    if (last !== null && Math.abs(position - last) > 1e-9) {
      const a = Math.ceil(Math.min(position, last) / tick),
        b = Math.floor(Math.max(position, last) / tick);
      if (b - a < 60) for (let n = a; n <= b; n++) wake.set(n, now);
    }
    last = position;
    const cx = W / 2,
      half = cx / CSS_PX_PER_VALUE;
    let live = false;
    g.fillStyle = color;
    for (
      let n = Math.ceil((position - half) / tick);
      n <= Math.floor((position + half) / tick);
      n++
    ) {
      const v = n * tick;
      if (v < MIN || v > MAX) continue;
      const x = Math.round(cx + (v - position) * CSS_PX_PER_VALUE) + 0.5,
        major = v % 100 === 0;
      let h = major ? 14 : 8,
        alpha = major ? 0.55 : 0.28;
      const t = wake.get(n);
      if (t !== undefined) {
        const e = Math.exp(-(now - t) / 240);
        if (e < 0.02) wake.delete(n);
        else {
          live = true;
          h += 12 * e;
          alpha += (0.95 - alpha) * e;
        }
      }
      g.globalAlpha = alpha;
      g.fillRect(x - 0.75, H - h, 1.5, h);
    }
    g.globalAlpha = 1;
    if (live) {
      cancelAnimationFrame(request);
      request = requestAnimationFrame(() => paint(element, canvas, position));
    }
  };
}

function SheetStrip() {
  const { store, useEditorState } = useEditor();
  const commitCount = useEditorState((s) => s.commitCount);
  const current = useEditorState((s) => s.project.currentSheetIndex);
  const revision = useEditorState((s) => s.photoLibraryRevision);
  const count = useEditorState((s) => s.project.sheets.length);
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      element.current!.querySelectorAll('canvas').forEach((canvas, i) => {
        drawThumbnail(canvas, store, store.getState().project.sheets[i]);
      });
    }, 60);
    return () => clearTimeout(timer);
  }, [store, commitCount, current, revision]);
  countRender('SheetStrip');
  return (
    <div className="strip" ref={element}>
      {Array.from({ length: count }, (_, i) => (
        <button
          key={i}
          aria-current={i === current}
          aria-label={`Sheet ${i + 1}`}
        >
          <canvas width={68} height={102} />
        </button>
      ))}
    </div>
  );
}

function Stage({ width, height, cssWidth, cssHeight }: CanvasSize) {
  const editor = useEditor();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [isReady, setIsReady] = useState(false);
  useEffect(() => {
    editor.engine = createEngine(canvas.current!, editor.store);
    editor.engine.requestDraw();
    setIsReady(true);
  }, [editor]);
  countRender('Stage');
  return (
    <canvas
      className="preview"
      ref={canvas}
      data-ready={isReady}
      width={width}
      height={height}
      style={{ width: cssWidth, height: cssHeight }}
    />
  );
}

export interface CanvasSize {
  width: number;
  height: number;
  cssWidth: number;
  cssHeight: number;
}
export function App(props: { editor: Editor; canvasSize: CanvasSize }) {
  return (
    <EditorContext.Provider value={props.editor}>
      <TopBar />
      <Stage {...props.canvasSize} />
      <SheetStrip />
      <ToolKeys />
      <Ruler />
    </EditorContext.Provider>
  );
}
export function Counted(props: { children: React.ReactNode }) {
  return (
    <Profiler id="app" onRender={() => window.commitCounter++}>
      {props.children}
    </Profiler>
  );
}
