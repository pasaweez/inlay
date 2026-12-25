import type { Page } from '@playwright/test';

export type FitMode = 'fill' | 'fit';

export type PaperSizeId =
  '4x6in' | '5x7in' | '6x8in' | '8x10in' | '6x6in' | 'a4' | 'story';

export interface CellState {
  /** Photos are numbered in the order they appear, because the real ids are random. */
  photoNumber: number | null;
  /** The number alone would not show two photos in each other's cells. */
  photoFileName: string | null;
  offsetXCellFraction: number;
  offsetYCellFraction: number;
  zoomRatio: number;
  rotationDeg: number;
  isFlippedHorizontally: boolean;
  isFlippedVertically: boolean;
  fitMode: FitMode;
}

export interface SheetState {
  layoutId: string;
  cells: CellState[];
}

export interface Sides {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface Adjustments {
  contrast: number;
  brightness: number;
  blackPoint: number;
  saturation: number;
  warmth: number;
  tint: number;
}

export interface ProjectState {
  currentSheetIndex: number;
  sheets: SheetState[];
  sheetStyle: {
    marginPercent: Sides;
    spacingPercent: number;
    cornerRadiusPercent: number;
    backgroundColor: string;
    paperSizeId: PaperSizeId;
    isLandscape: boolean;
    defaultFitMode: FitMode;
    isBorderlessPrint: boolean;
  };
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
  sizePhotoPx: { width: number; height: number };
}

/**
 * What a test reads from an app that the screen does not show.
 * The new app supplies this object as `window.__inlay` when its URL has `?test`.
 */
export interface TestHook {
  isReady(): boolean;
  /** Photos are still loading. */
  isBusy(): boolean;
  /** A change is not yet in storage. */
  hasUnsavedChanges(): Promise<boolean>;
  readProject(): ProjectState;
  readPhotos(): PhotoInfo[];
  readSelectedCellIndex(): number | null;
  readSnapGuideCount(): number;
  /** Cell rectangles of the current sheet, in CSS pixels of the viewport. */
  readCellRectsCssPx(): RectCssPx[];
}

export interface SavedFile {
  fileName: string;
  bytes: Buffer;
}

export type HookAnswer<Method extends keyof TestHook> = Awaited<
  ReturnType<TestHook[Method]>
>;

export interface AppAdapter {
  readonly name: 'old' | 'new';
  /** Runs once for each page, before the first navigation. */
  prepare(page: Page): Promise<void>;
  call<Method extends keyof TestHook>(
    page: Page,
    method: Method,
  ): Promise<HookAnswer<Method>>;
  /** Runs `action`, which must save exactly one file, and returns that file. */
  captureSavedFile(page: Page, action: () => Promise<void>): Promise<SavedFile>;
}
