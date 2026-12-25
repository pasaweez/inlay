// How big the Sheet is on the Stage, and the two motions of its box.
import { getHeightToWidthRatio } from '../domain/paper.ts';
import type { SheetStyle, SizeCanvasPx } from '../domain/types.ts';
import { isMotionReduced } from '../drawing/motion.ts';
import { sheetSizeStore } from './sheetSize.ts';

const MIN_SHEET_WIDTH_CSS_PX = 120;
// A wider canvas costs time on each frame and shows no more detail on a screen.
const MAX_PREVIEW_WIDTH_CANVAS_PX = 1000;
const EASING = 'cubic-bezier(.2,.8,.2,1)';

export interface StageElements {
  stage: HTMLElement;
  sheetBox: HTMLElement;
  holdButton: HTMLElement;
}

/** Fits the box into the Stage, above the Hold button, and returns the size for the canvas. */
function sizeSheetBox(
  { stage, sheetBox, holdButton }: StageElements,
  sheetStyle: SheetStyle,
): SizeCanvasPx {
  const bounds = stage.getBoundingClientRect();
  const style = getComputedStyle(stage);
  const paddingY =
    parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
  const paddingX =
    parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
  const holdHeight = holdButton.offsetHeight + parseFloat(style.rowGap || '0');
  const ratio = getHeightToWidthRatio(sheetStyle);
  // Read by the CSS of each thumbnail.
  document.documentElement.style.setProperty(
    '--sheet-aspect-ratio',
    String(1 / ratio),
  );
  const widthCssPx = Math.max(
    MIN_SHEET_WIDTH_CSS_PX,
    Math.floor(
      Math.min(
        bounds.width - paddingX,
        (bounds.height - paddingY - holdHeight) / ratio,
      ),
    ),
  );
  sheetBox.style.width = `${widthCssPx}px`;
  sheetBox.style.height = `${Math.round(widthCssPx * ratio)}px`;
  const width = Math.min(
    MAX_PREVIEW_WIDTH_CANVAS_PX,
    Math.round(widthCssPx * (devicePixelRatio || 1)),
  );
  const height = Math.round(width * ratio);
  sheetSizeStore.set({
    widthCssPx,
    widthCanvasPx: width,
    heightCanvasPx: height,
  });
  return { width, height };
}

export function resizeSheetToStage(
  elements: StageElements,
  sheetStyle: SheetStyle,
  motion: 'none' | 'paperChange',
): SizeCanvasPx {
  const { sheetBox } = elements;
  const before = sheetBox.getBoundingClientRect();
  const size = sizeSheetBox(elements, sheetStyle);
  if (motion === 'paperChange') animatePaperChange(sheetBox, before);
  return size;
}

function animatePaperChange(sheetBox: HTMLElement, before: DOMRect): void {
  const after = sheetBox.getBoundingClientRect();
  if (isMotionReduced() || !after.width) return;
  const moveX = before.left + before.width / 2 - (after.left + after.width / 2);
  const moveY = before.top + before.height / 2 - (after.top + after.height / 2);
  const scale = `${before.width / after.width},${before.height / after.height}`;
  sheetBox.animate(
    [
      {
        transformOrigin: '50% 50%',
        transform: `translate(${moveX}px,${moveY}px) scale(${scale})`,
      },
      { transformOrigin: '50% 50%', transform: 'none' },
    ],
    { duration: 260, easing: EASING },
  );
}

export function playSheetSlide(
  sheetBox: HTMLElement,
  direction: 'toNext' | 'toPrevious',
): void {
  if (isMotionReduced()) return;
  const fromX = direction === 'toNext' ? 28 : -28;
  sheetBox.animate(
    [
      { opacity: 0.3, transform: `translateX(${fromX}px)` },
      { opacity: 1, transform: 'none' },
    ],
    { duration: 220, easing: EASING },
  );
}
