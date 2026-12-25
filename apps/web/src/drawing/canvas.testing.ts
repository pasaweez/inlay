/** A canvas that draws nothing and writes down each call, so that two drawings can be compared. */

export type CanvasLog = unknown[][];

export interface FakeCanvas {
  name: string;
  width: number;
  height: number;
  clientWidth: number;
  getContext(type: string, options?: unknown): unknown;
  toBlob(done: (blob: Blob) => void, type: string, quality: number): void;
}

/** The pixels that getImageData() gives: all values, and some fully transparent pixels. */
export function createPixels(width: number, height: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i++) data[i] = (i * 97 + (i >> 5)) % 256;
  for (let i = 3; i < data.length; i += 44) data[i] = 0;
  return data;
}

export function createFakeDom() {
  const log: CanvasLog = [];
  const counts = new Map<string, number>();

  function createCanvas(name: string, clientWidth = 0): FakeCanvas {
    const size = { width: 300, height: 150 };
    let context: unknown;
    const canvas: FakeCanvas = {
      name,
      clientWidth,
      get width() {
        return size.width;
      },
      set width(value: number) {
        size.width = value;
        log.push([name, 'width', value]);
      },
      get height() {
        return size.height;
      },
      set height(value: number) {
        size.height = value;
        log.push([name, 'height', value]);
      },
      getContext(_type, options) {
        if (!context) {
          log.push([name, 'getContext', options]);
          context = createContext(log, canvas);
        }
        return context;
      },
      toBlob(done, type, quality) {
        log.push([name, 'toBlob', type, quality]);
        done(new Blob(['pixels'], { type }));
      },
    };
    return canvas;
  }

  return {
    log,
    createCanvas,
    document: {
      createElement() {
        const count = (counts.get('made') ?? 0) + 1;
        counts.set('made', count);
        return createCanvas(`made${count}`);
      },
    },
  };
}

function createContext(log: CanvasLog, canvas: FakeCanvas) {
  // A canvas and a gradient are other objects on each side, so write down only what they are.
  const describe = (value: unknown) => {
    if (typeof value !== 'object' || value === null) return value;
    if ('getContext' in value) return 'canvas';
    return 'addColorStop' in value ? 'gradient' : value;
  };
  const record =
    (method: string) =>
    (...args: unknown[]) => {
      log.push([canvas.name, method, ...args.map(describe)]);
    };
  const methods: Record<string, unknown> = {
    canvas,
    createLinearGradient: (...args: number[]) => {
      record('createLinearGradient')(...args);
      return { addColorStop: record('addColorStop') };
    },
    getImageData: (x: number, y: number, width: number, height: number) => {
      record('getImageData')(x, y, width, height);
      return { data: createPixels(width, height) };
    },
    putImageData: (image: { data: Uint8ClampedArray }) => {
      log.push([canvas.name, 'putImageData', Array.from(image.data)]);
    },
  };
  return new Proxy(methods, {
    get: (target, property: string) => target[property] ?? record(property),
    set: (_target, property: string, value: unknown) => {
      log.push([canvas.name, 'set', property, describe(value)]);
      return true;
    },
  });
}
