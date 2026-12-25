// The shape that slides from the old choice to the new one. It is a plain element that React does not
// know, because it must remember where it was also after its host is built again.
import { useLayoutEffect, type RefObject } from 'react';
import { isMotionReduced } from '../drawing/motion.ts';

export type HighlightShape = 'key' | 'outline' | 'fill' | 'swatch' | 'tab';

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** By group, so that the next host of a group can start where the last one ended. */
const lastHighlightRects = new Map<string, Box>();

function putAt(highlight: HTMLElement, box: Box): void {
  highlight.style.transform = `translate(${box.x}px,${box.y}px)`;
  highlight.style.width = `${box.width}px`;
  highlight.style.height = `${box.height}px`;
}

/** Puts a new highlight at box, sliding there from the old place when it had another one. */
function placeNew(highlight: HTMLElement, box: Box, previous?: Box): void {
  highlight.style.transition = 'none';
  const slideFrom =
    previous && hasMoved(previous, box) && !isMotionReduced() ? previous : null;
  putAt(highlight, slideFrom ?? box);
  // Makes the browser apply the start place before the transition is back.
  void highlight.offsetWidth;
  highlight.style.transition = '';
  if (slideFrom) putAt(highlight, box);
}

function hasMoved(a: Box, b: Box): boolean {
  return a.x !== b.x || a.y !== b.y || a.width !== b.width;
}

export function moveHighlight(
  host: Element | null,
  target: HTMLElement | null,
  group: string,
  shape: HighlightShape,
): void {
  if (!host) return;
  let highlight = host.querySelector<HTMLElement>(
    ':scope > .selection-highlight',
  );
  if (!target) {
    if (highlight) highlight.style.opacity = '0';
    return;
  }
  const box = {
    x: target.offsetLeft,
    y: target.offsetTop,
    width: target.offsetWidth,
    height: target.offsetHeight,
  };
  if (highlight) putAt(highlight, box);
  else {
    highlight = document.createElement('span');
    highlight.className = 'selection-highlight';
    highlight.dataset.shape = shape;
    highlight.setAttribute('aria-hidden', 'true');
    host.prepend(highlight);
    placeNew(highlight, box, lastHighlightRects.get(group));
  }
  highlight.style.opacity = '1';
  lastHighlightRects.set(group, box);
}

/** Follows the element that matches targetSelector inside the host, after each render. */
export function useSelectionHighlight(
  hostRef: RefObject<Element | null>,
  targetSelector: string,
  group: string,
  shape: HighlightShape,
): void {
  useLayoutEffect(() => {
    const host = hostRef.current;
    const target = host?.querySelector<HTMLElement>(targetSelector) ?? null;
    moveHighlight(host, target, group, shape);
  });
}
