// The marks of the Ruler on its canvas. A mark that the needle just passed glows for a moment.
import { getCssPxPerValue, getTickSpacing } from './rulerMath.ts';
import type { RulerProps } from './Ruler.tsx';

const GLOW_DURATION_MS = 240;
const GLOW_HEIGHT_CSS_PX = 12;

export interface RulerPainter {
  paint(needleValue: number): void;
  /** A canvas does not follow CSS, so the color is read again after a change of the color scheme. */
  forgetColor(): void;
  destroy(): void;
}

interface Marks {
  context: CanvasRenderingContext2D;
  widthCssPx: number;
  heightCssPx: number;
  needleValue: number;
  props: RulerProps;
}

/** Makes the canvas match the screen, and clears it. */
function prepareCanvas(element: HTMLElement, canvas: HTMLCanvasElement) {
  const widthCssPx = element.clientWidth || 300;
  const heightCssPx = element.clientHeight || 44;
  const pixelRatio = devicePixelRatio || 1;
  if (canvas.width !== Math.round(widthCssPx * pixelRatio)) {
    canvas.width = Math.round(widthCssPx * pixelRatio);
    canvas.height = Math.round(heightCssPx * pixelRatio);
  }
  const context = canvas.getContext('2d')!;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.clearRect(0, 0, widthCssPx, heightCssPx);
  return { context, widthCssPx, heightCssPx };
}

/** Returns true while a glow still fades. */
function drawTicks(marks: Marks, glowStartsAtMs: Map<number, number>): boolean {
  const { context, widthCssPx, heightCssPx, needleValue, props } = marks;
  const { tickValue, midTickEvery } = getTickSpacing(props);
  const cssPxPerValue = getCssPxPerValue(props);
  const centerCssPx = widthCssPx / 2;
  const visibleValue = centerCssPx / cssPxPerValue;
  const lastTick = Math.floor((needleValue + visibleValue) / tickValue);
  const nowMs = performance.now();
  let isGlowing = false;
  for (
    let tick = Math.ceil((needleValue - visibleValue) / tickValue);
    tick <= lastTick;
    tick++
  ) {
    const value = tick * tickValue;
    if (value < props.minValue - 1e-6 || value > props.maxValue + 1e-6)
      continue;
    const x =
      Math.round(centerCssPx + (value - needleValue) * cssPxPerValue) + 0.5;
    const isLabelled = props.labelledValues.some(
      (labelled) => Math.abs(labelled - value) < tickValue / 2,
    );
    const isMid = tick % midTickEvery === 0;
    let height = isLabelled ? 14 : isMid ? 11 : 8;
    let alpha = isLabelled ? 0.55 : isMid ? 0.4 : 0.28;
    const glowStartedAtMs = glowStartsAtMs.get(tick);
    if (glowStartedAtMs !== undefined) {
      const glow = Math.exp(-(nowMs - glowStartedAtMs) / GLOW_DURATION_MS);
      if (glow < 0.02) glowStartsAtMs.delete(tick);
      else {
        isGlowing = true;
        height += GLOW_HEIGHT_CSS_PX * glow;
        alpha += (0.95 - alpha) * glow;
      }
    }
    context.globalAlpha = alpha;
    context.fillRect(x - 0.75, heightCssPx - height, 1.5, height);
  }
  return isGlowing;
}

function drawDefaultDot(marks: Marks): void {
  const { context, widthCssPx, heightCssPx, needleValue, props } = marks;
  const x =
    widthCssPx / 2 +
    (props.defaultValue - needleValue) * getCssPxPerValue(props);
  if (x <= -4 || x >= widthCssPx + 4) return;
  context.globalAlpha = 0.5;
  context.beginPath();
  context.arc(x, heightCssPx - 24, 2.5, 0, 7);
  context.fill();
}

export function createRulerPainter(
  element: HTMLElement,
  canvas: HTMLCanvasElement,
  getProps: () => RulerProps,
): RulerPainter {
  const glowStartsAtMs = new Map<number, number>();
  let color: string | null = null;
  let lastNeedleValue: number | null = null;
  let frameId = 0;

  /** Starts the glow of every mark between the last place of the needle and this one. */
  function markPassedTicks(needleValue: number): void {
    const last = lastNeedleValue;
    lastNeedleValue = needleValue;
    if (last === null || Math.abs(needleValue - last) <= 1e-9) return;
    const { tickValue } = getTickSpacing(getProps());
    const first = Math.ceil(Math.min(needleValue, last) / tickValue - 1e-6);
    const end = Math.floor(Math.max(needleValue, last) / tickValue + 1e-6);
    // A jump over many marks does not light them all.
    if (end - first >= 60) return;
    for (let tick = first; tick <= end; tick++)
      glowStartsAtMs.set(tick, performance.now());
  }

  function paint(needleValue: number): void {
    const size = prepareCanvas(element, canvas);
    color ??= getComputedStyle(element).color;
    markPassedTicks(needleValue);
    const marks = { ...size, needleValue, props: getProps() };
    size.context.fillStyle = color;
    const isGlowing = drawTicks(marks, glowStartsAtMs);
    drawDefaultDot(marks);
    size.context.globalAlpha = 1;
    cancelAnimationFrame(frameId);
    if (isGlowing)
      frameId = requestAnimationFrame(() => paint(lastNeedleValue!));
  }

  return {
    paint,
    forgetColor: () => (color = null),
    destroy: () => cancelAnimationFrame(frameId),
  };
}
