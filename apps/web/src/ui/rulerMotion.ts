// The needle of the Ruler: dragging it, the slowing motion after a quick release, and the steps.
import { flushSync } from 'react-dom';
import { clampNumber } from '../domain/numbers.ts';
import { easeOutCubic, isMotionReduced } from '../drawing/motion.ts';
import type { RulerPainter } from './drawRuler.ts';
import {
  getCssPxPerValue,
  getDetentRange,
  getNudgedValue,
  getResistedValue,
  getSteppedValue,
} from './rulerMath.ts';
import type { RulerProps } from './Ruler.tsx';

const DOUBLE_TAP_MS = 300;
// The speed of a release is taken over this time.
const SPEED_WINDOW_MS = 90;
// CSS pixels per millisecond.
const FLING_MIN_SPEED = 0.35;
const FLING_STOP_SPEED = 0.03;
const FLING_SLOWING_PER_MS = 0.994;
const SETTLE_DURATION_MS = 180;
const SPRING_DURATION_MS = 260;
const END_BOUNCE_DURATION_MS = 160;
const WHEEL_COMMIT_DELAY_MS = 300;
export const KEY_COMMIT_DELAY_MS = 400;

interface NeedleDrag {
  startXCssPx: number;
  startValue: number;
  samples: [atMs: number, xCssPx: number][];
}

export function createRulerMotion(
  element: HTMLElement,
  painter: RulerPainter,
  getProps: () => RulerProps,
) {
  /** Where the needle is drawn while it moves on its own. null: at the value. */
  let needleValue: number | null = null;
  let frameId = 0;
  let drag: NeedleDrag | null = null;
  let lastTapAtMs = 0;
  let commitTimer: ReturnType<typeof setTimeout> | undefined;

  const sync = () => painter.paint(needleValue ?? getProps().value);
  const commit = () => getProps().onCommit();

  /** Renders at once, so that the next step reads the value that the app really took. */
  function change(value: number): void {
    flushSync(() => getProps().onChange(value));
  }

  function setValue(value: number, isExact = false): void {
    const next = getSteppedValue(value, getProps(), isExact);
    if (next === getProps().value) return;
    change(next);
    sync();
  }

  function commitLater(delayMs: number): void {
    clearTimeout(commitTimer);
    commitTimer = setTimeout(commit, delayMs);
  }

  function stop(): void {
    cancelAnimationFrame(frameId);
    frameId = 0;
  }

  function rest(done?: () => void): void {
    needleValue = null;
    sync();
    done?.();
  }

  function glideTo(target: number, durationMs: number, done: () => void): void {
    stop();
    const from = needleValue ?? getProps().value;
    if (isMotionReduced() || Math.abs(target - from) < 1e-6) return rest(done);
    const startedAtMs = performance.now();
    const step = (nowMs: number) => {
      const progressRatio = easeOutCubic((nowMs - startedAtMs) / durationMs);
      needleValue = from + (target - from) * progressRatio;
      sync();
      if (progressRatio < 1) frameId = requestAnimationFrame(step);
      else {
        frameId = 0;
        rest(done);
      }
    };
    frameId = requestAnimationFrame(step);
  }

  const settle = () => glideTo(getProps().value, SETTLE_DURATION_MS, commit);

  function fling(valuePerMs: number): void {
    let position = needleValue ?? getProps().value;
    let speed = valuePerMs;
    let lastAtMs = performance.now();
    stop();
    const step = (nowMs: number) => {
      const elapsedMs = Math.min(32, nowMs - lastAtMs);
      lastAtMs = nowMs;
      speed *= Math.pow(FLING_SLOWING_PER_MS, elapsedMs);
      position += speed * elapsedMs;
      const { minValue, maxValue } = getProps();
      if (position < minValue || position > maxValue) {
        position = clampNumber(position, minValue, maxValue);
        setValue(position, true);
        needleValue = position;
        return glideTo(getProps().value, END_BOUNCE_DURATION_MS, commit);
      }
      setValue(position, true);
      needleValue = position;
      sync();
      if (Math.abs(speed * getCssPxPerValue(getProps())) < FLING_STOP_SPEED) {
        frameId = 0;
        return settle();
      }
      frameId = requestAnimationFrame(step);
    };
    frameId = requestAnimationFrame(step);
  }

  /** A second tap within 300 ms goes back to the default. */
  function takeDoubleTap(): boolean {
    const nowMs = performance.now();
    const isDoubleTap = nowMs - lastTapAtMs < DOUBLE_TAP_MS;
    lastTapAtMs = nowMs;
    if (!isDoubleTap) return false;
    setValue(getProps().defaultValue);
    commit();
    return true;
  }

  function startDrag(pointerId: number, xCssPx: number): void {
    stop();
    element.setPointerCapture(pointerId);
    const startValue = needleValue ?? getProps().value;
    needleValue = startValue;
    drag = takeDoubleTap()
      ? null
      : {
          startXCssPx: xCssPx,
          startValue,
          samples: [[performance.now(), xCssPx]],
        };
  }

  function moveDrag(xCssPx: number): void {
    if (!drag) return;
    const { samples } = drag;
    const nowMs = performance.now();
    const rawValue =
      drag.startValue -
      (xCssPx - drag.startXCssPx) / getCssPxPerValue(getProps());
    samples.push([nowMs, xCssPx]);
    while (samples.length > 2 && nowMs - samples[0][0] > SPEED_WINDOW_MS)
      samples.shift();
    setValue(rawValue);
    const props = getProps();
    const isHeld =
      props.detentValue !== null &&
      props.value === props.detentValue &&
      Math.abs(rawValue - props.detentValue) < getDetentRange(props);
    needleValue = isHeld
      ? props.detentValue
      : getResistedValue(rawValue, props, element.clientWidth || 300);
    sync();
  }

  function endDrag(xCssPx: number, isRelease: boolean): void {
    if (!drag) return;
    const [firstAtMs, firstXCssPx] = drag.samples[0];
    const nowMs = performance.now();
    const elapsedMs = nowMs - firstAtMs;
    // A finger that rested before it lifted has no speed.
    const isFresh = nowMs - drag.samples.at(-1)![0] < 60;
    const speed =
      elapsedMs > 0 && isFresh ? (xCssPx - firstXCssPx) / elapsedMs : 0;
    drag = null;
    const { value, minValue, maxValue } = getProps();
    if (
      needleValue !== null &&
      (needleValue < minValue || needleValue > maxValue)
    )
      return glideTo(value, SPRING_DURATION_MS, commit);
    if (Math.abs(speed) > FLING_MIN_SPEED && isRelease)
      return fling(-speed / getCssPxPerValue(getProps()));
    settle();
  }

  return {
    sync,
    setValue,
    change,
    commitLater,
    startDrag,
    moveDrag,
    endDrag,
    nudge(direction: -1 | 1) {
      const { value, typedInput } = getProps();
      setValue(getNudgedValue(value, direction, typedInput), true);
    },
    turnWheel(deltaCssPx: number) {
      setValue(getProps().value + deltaCssPx / getCssPxPerValue(getProps()));
      commitLater(WHEEL_COMMIT_DELAY_MS);
    },
    /** A waiting commit still runs: the value has already changed. */
    destroy: stop,
  };
}

export type RulerMotion = ReturnType<typeof createRulerMotion>;
