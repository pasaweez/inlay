import { getCurrentSheet } from '../domain/project.ts';
import type {
  Adjustments,
  PhotoId,
  PhotoTransform,
  Project,
  Sheet,
  SheetStyle,
  SizePhotoPx,
} from '../domain/types.ts';
import type { Editor } from '../editor/createEditor.ts';
import { hasEqualContent } from '../editor/editorStore.ts';
import { getCellRects } from '../geometry/sheetGeometry.ts';
import { openProjectStorage } from '../storage/projectStorage.ts';

export interface CellState extends PhotoTransform {
  /** Photos are numbered in the order they appear, because the real ids are random. */
  photoNumber: number | null;
  /** The number alone would not show two photos in each other's cells. */
  photoFileName: string | null;
}

export interface ProjectState {
  currentSheetIndex: Project['currentSheetIndex'];
  sheets: { layoutId: Sheet['layoutId']; cells: CellState[] }[];
  sheetStyle: SheetStyle;
  adjustments: Adjustments;
}

export interface RectCssPx {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PhotoInfo {
  fileName: string;
  sizePhotoPx: SizePhotoPx;
}

/**
 * What a test reads from the app that the screen does not show.
 * It is `window.__inlay` when the URL has `?test`.
 */
export interface TestHook {
  isReady(): boolean;
  /** Photos are still loading, or a ready Photo has no decoded thumbnail yet: after a reload the Sheet Strip draws once more then. */
  isBusy(): boolean;
  /** A change is not yet in storage. */
  hasUnsavedChanges(): Promise<boolean>;
  readProject(): ProjectState;
  readPhotos(): PhotoInfo[];
  readSelectedCellIndex(): number | null;
  readSnapGuideCount(): number;
  /** Cell rects of the Current Sheet, in CSS pixels of the viewport. The hook finds the canvas in the page, so the Editor needs no function that only tests use. */
  readCellRectsCssPx(): RectCssPx[];
}

declare global {
  interface Window {
    __inlay?: TestHook;
  }
}

/** Adds window.__inlay, only when the address has ?test. Not for app code. */
export function installTestHook(editor: Editor): void {
  if (/[?&]test\b/.test(location.search))
    window.__inlay = createTestHook(editor);
}

function createTestHook(editor: Editor): TestHook {
  const { store, photoLibrary } = editor;
  let storage: ReturnType<typeof openProjectStorage> | undefined;

  return {
    isReady: () => store.getState().commitCount > 0,
    isBusy: () =>
      store.getState().photosToLoadCount > 0 ||
      photoLibrary
        .getReadyPhotos()
        .some(
          (photo) =>
            photo.thumbnailUrl !== null &&
            !photoLibrary.thumbnailSource.getImage(photo.id),
        ),
    async hasUnsavedChanges() {
      storage ??= openProjectStorage();
      const saved = await (await storage).loadProject();
      return !saved || !hasEqualContent(saved, store.getState().project);
    },
    readProject: () => toProjectState(editor, store.getState().project),
    readPhotos: () =>
      photoLibrary.getReadyPhotos().map((photo) => ({
        fileName: photo.fileName,
        sizePhotoPx: photo.sizePhotoPx!,
      })),
    readSelectedCellIndex: () => store.getState().selectedCellIndex,
    readSnapGuideCount: () => editor.getSnapGuideCount(),
    readCellRectsCssPx: () => readCellRects(editor),
  };
}

function toProjectState(editor: Editor, project: Project): ProjectState {
  const photoNumbers = new Map<PhotoId, number>();
  const getPhotoNumber = (photoId: PhotoId) => {
    if (!photoNumbers.has(photoId))
      photoNumbers.set(photoId, photoNumbers.size);
    return photoNumbers.get(photoId)!;
  };
  return {
    currentSheetIndex: project.currentSheetIndex,
    sheets: project.sheets.map((sheet) => ({
      layoutId: sheet.layoutId,
      cells: sheet.cells.map(({ photoId, ...transform }) => ({
        ...transform,
        photoNumber: photoId === null ? null : getPhotoNumber(photoId),
        photoFileName:
          photoId === null
            ? null
            : (editor.photoLibrary.getPhoto(photoId)?.fileName ?? null),
      })),
    })),
    sheetStyle: project.sheetStyle,
    adjustments: project.adjustments,
  };
}

function readCellRects(editor: Editor): RectCssPx[] {
  // The hook finds the canvas itself, so the Editor needs no function that only tests use.
  const canvas = document.querySelector<HTMLCanvasElement>(
    'canvas[aria-label="Sheet canvas"]',
  );
  const canvasSize = editor.getCanvasSize();
  if (!canvas || !canvasSize.width) return [];
  const bounds = canvas.getBoundingClientRect();
  const cssPxPerCanvasPx = bounds.width / canvasSize.width;
  const { project } = editor.store.getState();
  return getCellRects(
    canvasSize,
    getCurrentSheet(project).layoutId,
    project.sheetStyle,
    editor.getEdgeAllowance(),
  ).map((rect) => ({
    x: bounds.x + rect.x * cssPxPerCanvasPx,
    y: bounds.y + rect.y * cssPxPerCanvasPx,
    width: rect.width * cssPxPerCanvasPx,
    height: rect.height * cssPxPerCanvasPx,
  }));
}
