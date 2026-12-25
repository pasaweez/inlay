// Runs the whole script of the old app, unchanged, with a fake page around it.
// Its own test hook (`?test`) gives its state.
import { readFileSync } from 'node:fs';
import {
  createMemoryLocalStorage,
  FakeCanvas,
  FakeElement,
  FakeTarget,
} from './fakeBrowser.testing.ts';

const source = readFileSync(
  new URL('../../../../index.html', import.meta.url),
  'utf8',
);
const script = source.slice(
  source.indexOf('<script>\n{') + '<script>\n'.length,
  source.indexOf('</script>\n</body>'),
);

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
export interface OldProject {
  sheets: { id: string; layoutId: string; cells: OldCell[] }[];
  cur: number;
  style: Record<string, unknown> & { bg: string; gap: number; bl: boolean };
  adj: Record<string, number>;
}
/** The object that the old app puts on `window.__inlay`. */
export interface OldHook {
  P: OldProject;
  sel: number;
  tab: string;
  hist: string[];
  hi: number;
  guides: unknown[];
  swapMode: boolean;
  images: Map<string, { status: string; name: string }>;
  cv: FakeCanvas;
  commit(): void;
  draw(): void;
}

// The old Sheet Strip draws small canvases, and drawing clamps the Offsets of those Sheets.
function createStripElement(onDraw: () => void) {
  const strip = new FakeElement();
  return {
    strip,
    getCanvases: () => {
      // After the old app has drawn into them.
      queueMicrotask(onDraw);
      const found = strip.innerHTML.matchAll(
        /<canvas width="68" height="(\d+)">/g,
      );
      return [...found].map((match) =>
        Object.assign(new FakeElement('CANVAS'), {
          width: 68,
          height: Number(match[1]),
        }),
      );
    },
  };
}

function createPage(onStripDraw: () => void) {
  const elements = new Map<string, FakeElement | null>();
  const sheetBox = new FakeElement();
  const strip = createStripElement(onStripDraw);
  elements.set('#paper', sheetBox);
  elements.set('#cv', new FakeCanvas(sheetBox));
  elements.set('#strip', strip.strip);
  // Nothing of these is open.
  elements.set('.sheet.on', null);
  elements.set('#pad', null);
  const query = (selector: string) => {
    if (!elements.has(selector)) elements.set(selector, new FakeElement());
    return elements.get(selector)!;
  };
  const document = {
    documentElement: new FakeElement(),
    querySelector: query,
    querySelectorAll: (selector: string) =>
      selector === '#strip .sh canvas' ? strip.getCanvases() : [],
    createElement: (tagName: string) => new FakeElement(tagName),
  };
  return { document, query };
}

/** `onStripDraw` runs each time the old Sheet Strip draws its thumbnails. */
export function startOldApp(onStripDraw: () => void) {
  const page = createPage(onStripDraw);
  const window = new FakeTarget();
  const fakeWindow: { __inlay?: OldHook } = {};
  const toasts: string[] = [];
  const toast = page.query('#toast');
  let text = '';
  Object.defineProperty(toast, 'textContent', {
    get: () => text,
    set: (message: string) => {
      text = message;
      toast.appended = [];
      toasts.push(message);
    },
  });
  // eslint-disable-next-line typescript/no-implied-eval, typescript/no-unsafe-call
  new Function(
    'document',
    'window',
    'location',
    'addEventListener',
    'removeEventListener',
    'localStorage',
    'getComputedStyle',
    'ResizeObserver',
    'devicePixelRatio',
    'innerWidth',
    'innerHeight',
    script,
  )(
    page.document,
    fakeWindow,
    { search: '?test' },
    window.addEventListener.bind(window),
    window.removeEventListener.bind(window),
    createMemoryLocalStorage(),
    () => ({
      paddingTop: '24px',
      paddingBottom: '24px',
      paddingLeft: '24px',
      paddingRight: '24px',
      rowGap: '28px',
      color: '#000',
    }),
    class {
      observe() {}
    },
    1,
    1200,
    900,
  );
  return { app: fakeWindow.__inlay!, query: page.query, window, toasts };
}
export type OldApp = ReturnType<typeof startOldApp>;

/** A click on a control of the old app, given by the `data-` attribute that its handler reads. */
export function clickOld(
  old: OldApp,
  host: string,
  attribute: string,
  value = '',
) {
  const name = attribute.replace(/-./g, (part) => part[1].toUpperCase());
  const button = Object.assign(new FakeElement('BUTTON'), {
    dataset: { [name]: value },
  });
  const target = {
    closest: (selector: string) =>
      selector.includes(`[data-${attribute}]`) || selector === `#${attribute}`
        ? button
        : null,
  };
  (old.query(host) as unknown as { onclick(event: unknown): void }).onclick({
    target,
  });
}

/** Opens a menu of the old app and chooses the item with this label. */
export function chooseOldMenuItem(old: OldApp, label: string) {
  const menu = old.query('#menu') as FakeElement & {
    _items: (string | [string, string])[];
  };
  const index = menu._items.findIndex(
    (item) => typeof item !== 'string' && item[1] === label,
  );
  if (index < 0) throw new Error(`No menu item: ${label}`);
  clickOld(old, '#menu', 'mi', String(index));
}
