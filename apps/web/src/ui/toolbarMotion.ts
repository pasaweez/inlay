// The motion when the tools fold away or come back.
import { isMotionReduced } from '../drawing/motion.ts';

export interface FoldPlaces {
  toolbarHeightCssPx: number;
  sheet: DOMRect;
  holdButton: DOMRect;
}

const TIMING = { duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)' };

const find = (selector: string) =>
  document.querySelector<HTMLElement>(selector)!;

export function measureFoldParts(): FoldPlaces {
  return {
    toolbarHeightCssPx: find('[data-toolbar]').offsetHeight,
    sheet: find('[data-sheet-box]').getBoundingClientRect(),
    holdButton: find('[data-hold-button]').getBoundingClientRect(),
  };
}

export function animateToolbarFold(before: FoldPlaces): void {
  if (isMotionReduced()) return;
  const after = measureFoldParts();
  const grownCssPx = after.toolbarHeightCssPx - before.toolbarHeightCssPx;
  find('[data-toolbar]').animate(
    [{ transform: `translateY(${grownCssPx}px)` }, { transform: 'none' }],
    TIMING,
  );
  moveSheet(before.sheet, after.sheet);
  const { holdButton } = after;
  if (before.holdButton.top !== holdButton.top)
    find('[data-hold-button]').animate(
      [
        {
          transform: `translate(${before.holdButton.left - holdButton.left}px,${before.holdButton.top - holdButton.top}px)`,
        },
        { transform: 'none' },
      ],
      TIMING,
    );
}

function moveSheet(from: DOMRect, to: DOMRect): void {
  if (!to.width || (from.top === to.top && from.width === to.width)) return;
  find('[data-sheet-box]').animate(
    [
      {
        transformOrigin: '0 0',
        transform: `translate(${from.left - to.left}px,${from.top - to.top}px) scale(${from.width / to.width})`,
      },
      { transformOrigin: '0 0', transform: 'none' },
    ],
    TIMING,
  );
}
