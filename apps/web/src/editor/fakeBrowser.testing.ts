// Only as much of a browser as the old script and the Editor need to run in Node.
import { vi } from 'vitest';

export const STAGE_SIZE_CSS_PX = { width: 800, height: 900 };

/** Every method does nothing. Only what the code reads back has a value. */
function createContext2d(canvas: FakeElement): unknown {
  const values: Record<string, unknown> = { canvas };
  return new Proxy(values, {
    get(target, name: string) {
      if (name in target) return target[name];
      if (name === 'createLinearGradient')
        return () => ({ addColorStop: () => {} });
      if (name === 'getImageData')
        return () => ({ data: new Uint8ClampedArray(4) });
      return () => {};
    },
  });
}

type Listener = (event: unknown) => void;

export class FakeTarget {
  private readonly listeners = new Map<string, Set<Listener>>();

  addEventListener(
    type: string,
    listener: Listener,
    options?: { signal?: AbortSignal },
  ) {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
    options?.signal?.addEventListener('abort', () => set.delete(listener));
  }

  removeEventListener(type: string, listener: Listener) {
    this.listeners.get(type)?.delete(listener);
  }

  dispatch(type: string, event: Record<string, unknown> = {}) {
    let isPrevented = false;
    const sent = {
      type,
      target: this,
      preventDefault: () => (isPrevented = true),
      stopPropagation: () => {},
      ...event,
    };
    for (const listener of this.listeners.get(type) ?? []) listener(sent);
    return { isPrevented };
  }

  countListeners() {
    return [...this.listeners.values()].reduce((sum, set) => sum + set.size, 0);
  }
}

export class FakeElement extends FakeTarget {
  readonly tagName: string;
  width = 300;
  height = 150;
  innerHTML = '';
  textContent = '';
  value = '';
  disabled = false;
  offsetWidth = 40;
  offsetHeight = 32;
  offsetLeft = 0;
  offsetTop = 0;
  appended: FakeElement[] = [];
  readonly dataset: Record<string, string> = {};
  readonly style: Record<string, unknown> = { setProperty: () => {} };
  private readonly classes = new Set<string>();
  readonly classList = {
    add: (...names: string[]) => names.forEach((n) => this.classes.add(n)),
    remove: (...names: string[]) =>
      names.forEach((n) => this.classes.delete(n)),
    contains: (name: string) => this.classes.has(name),
    toggle: (name: string, isOn?: boolean) => {
      const next = isOn ?? !this.classes.has(name);
      if (next) this.classes.add(name);
      else this.classes.delete(name);
      return next;
    },
  };

  constructor(tagName = 'DIV') {
    super();
    this.tagName = tagName.toUpperCase();
  }

  get clientWidth() {
    return parseFloat(String(this.style.width ?? '')) || this.offsetWidth;
  }
  get parentElement() {
    return new FakeElement();
  }
  getContext() {
    return createContext2d(this);
  }
  toDataURL() {
    return `data:image/jpeg;size=${this.width}x${this.height}`;
  }
  toBlob(callback: (blob: Blob) => void, type: string) {
    callback(new Blob([`${this.width}x${this.height}`], { type }));
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, right: 0, bottom: 0, ...STAGE_SIZE_CSS_PX };
  }
  append(...children: FakeElement[]) {
    this.appended.push(...children);
  }
  prepend() {}
  insertAdjacentHTML() {}
  setAttribute() {}
  setPointerCapture() {}
  querySelector() {
    return null;
  }
  querySelectorAll() {
    return [];
  }
  closest() {
    return null;
  }
  animate() {}
  click() {}
  focus() {}
  scrollIntoView() {}
  remove() {}
}

/** The canvas is as wide on the screen as the box around it, as in both apps. */
export class FakeCanvas extends FakeElement {
  private readonly box: FakeElement;
  constructor(box: FakeElement) {
    super('CANVAS');
    this.box = box;
  }
  override getBoundingClientRect() {
    const width = parseFloat(String(this.box.style.width ?? '')) || 0;
    const height = parseFloat(String(this.box.style.height ?? '')) || 0;
    return { left: 10, top: 20, right: 0, bottom: 0, width, height };
  }
  override get clientWidth() {
    return this.getBoundingClientRect().width;
  }
}

export function createMemoryLocalStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, String(value)),
  };
}

/** The name of a fake photo file holds its size, such as `a-1200x800.jpg`. */
class FakeImage {
  complete = false;
  onload: (() => void) | null = null;
  naturalWidth = 0;
  naturalHeight = 0;
  private address = '';
  get src() {
    return this.address;
  }
  set src(address: string) {
    this.address = address;
    const size = /(\d+)x(\d+)/.exec(address);
    this.naturalWidth = Number(size?.[1] ?? 1);
    this.naturalHeight = Number(size?.[2] ?? 1);
    this.complete = true;
    queueMicrotask(() => this.onload?.());
  }
  decode() {
    return this.address.includes('broken')
      ? Promise.reject(new Error('Cannot decode'))
      : Promise.resolve();
  }
}

export function createFakeFile(name: string, type = 'image/jpeg'): File {
  return new File(['x'], name, { type });
}

export interface FakeBrowser {
  window: FakeTarget;
  motion: { isReduced: boolean };
}

/** Call vi.useRealTimers() and vi.unstubAllGlobals() after the test. */
export function installFakeBrowser(): FakeBrowser {
  const window = new FakeTarget();
  const motion = { isReduced: false };
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.useFakeTimers({
    toFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'performance',
      'Date',
    ],
  });
  vi.stubGlobal('addEventListener', window.addEventListener.bind(window));
  vi.stubGlobal('matchMedia', () => ({
    matches: motion.isReduced,
    addEventListener: () => {},
  }));
  vi.stubGlobal('document', {
    createElement: (tagName: string) => new FakeElement(tagName),
    querySelector: () => null,
  });
  vi.stubGlobal('Image', FakeImage);
  vi.stubGlobal('localStorage', createMemoryLocalStorage());
  vi.stubGlobal('createImageBitmap', () =>
    Promise.resolve({ close: () => {} }),
  );
  vi.spyOn(URL, 'createObjectURL').mockImplementation(
    (file) => `blob:${(file as File).name}`,
  );
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  return { window, motion };
}
