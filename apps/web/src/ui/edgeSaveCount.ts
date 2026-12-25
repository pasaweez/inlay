import { createValueStore } from './createValueStore.ts';

/** Goes up with each saved Edge Allowance, so that the Export dialog draws its files again. */
export const edgeSaveCountStore = createValueStore(0);
