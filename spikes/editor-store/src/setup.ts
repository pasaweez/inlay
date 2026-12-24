// The light scene, the canvas size from the address, and the test hook.
import { counters, photos } from './engine';
import type { CanvasSize, Editor } from './ui';
import type { EditorState, Project, Sheet } from './store/core';

declare global {
  interface Window {
    commitCounter: number;
    renderCounts: Record<string, number>;
    renderedState?: EditorState;
    spike: unknown;
  }
}
window.commitCounter = 0;
window.renderCounts = {};

export const emptyProject: Project = {
  sheets: [],
  currentSheetIndex: 0,
  marginPercent: 3.5,
  spacingPercent: 1.5,
  backgroundColor: '#ffffff',
};

export function getCanvasSize(): CanvasSize {
  const query = new URLSearchParams(location.search);
  return {
    width: Number(query.get('width')),
    height: Number(query.get('height')),
    cssWidth: Number(query.get('cssWidth')),
    cssHeight: Number(query.get('cssHeight')),
  };
}

async function loadPhoto(dataUrl: string) {
  const blob = await (await fetch(dataUrl)).blob();
  const bitmap = await createImageBitmap(blob, {
    resizeWidth: 1400,
    resizeHeight: 933,
    resizeQuality: 'high',
  });
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 160;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, 240, 160);
  const thumbnail = new Image();
  thumbnail.src = canvas.toDataURL('image/jpeg', 0.72);
  await thumbnail.decode();
  return { width: 1500, height: 1000, bitmap, thumbnail };
}

export function installHook(editor: Editor, historyLength: () => number) {
  window.spike = {
    editor,
    counters,
    getHistoryLength: historyLength,
    async loadScene(dataUrls: string[]) {
      for (const [i, url] of dataUrls.entries())
        photos.set('photo' + i, await loadPhoto(url));
      const sheet = (id: string): Sheet => ({
        id,
        cells: dataUrls.map((_, i) => ({
          photoId: 'photo' + i,
          offsetXCellFraction: 0,
          offsetYCellFraction: 0,
          zoomRatio: i === 0 ? 2 : 1,
        })),
      });
      editor.store.openProject({
        ...emptyProject,
        sheets: [sheet('sheet1'), sheet('sheet2')],
      });
      editor.engine!.select(0);
    },
  };
}
