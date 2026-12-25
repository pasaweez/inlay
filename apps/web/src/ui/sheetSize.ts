import { createValueStore } from './createValueStore.ts';

/** Size of the box around the canvas, and of the canvas in it. */
export const sheetSizeStore = createValueStore({
  widthCssPx: 0,
  widthCanvasPx: 0,
  heightCanvasPx: 0,
});
