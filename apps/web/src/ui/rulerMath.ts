import { clampNumber } from '../domain/numbers.ts';
import type { RulerProps } from './Ruler.tsx';

// Marks of one ruler are about this far apart.
const TICK_GAP_CSS_PX = 9;
const TICKS_PER_LABEL = [5, 10, 20, 25, 40, 50];
// The needle stops at the Ruler Detent within this part of the range.
const DETENT_RANGE_RATIO = 0.012;

export function getCssPxPerValue(props: RulerProps): number {
  return (
    props.cssPxPerValue ?? Math.max(2, 640 / (props.maxValue - props.minValue))
  );
}

/** Splits the gap between two labelled marks into a round number of ticks. */
export function getTickSpacing(props: RulerProps): {
  tickValue: number;
  /** Every this many ticks, one is longer. */
  midTickEvery: number;
} {
  const [first, second] = props.labelledValues;
  const gap = second - first || (props.maxValue - props.minValue) / 4;
  const gapCssPx = gap * getCssPxPerValue(props);
  const distance = (count: number) =>
    Math.abs(gapCssPx / count - TICK_GAP_CSS_PX);
  const count = TICKS_PER_LABEL.reduce((best, next) =>
    distance(next) < distance(best) ? next : best,
  );
  let midTickEvery = 5;
  if (count % 5) midTickEvery = count / (count % 4 ? 1 : 4);
  return { tickValue: gap / count, midTickEvery };
}

export function getDetentRange(props: RulerProps): number {
  return (props.maxValue - props.minValue) * DETENT_RANGE_RATIO;
}

/** Rounds to the step and the range. An inexact value near the detent becomes the detent. */
export function getSteppedValue(
  value: number,
  props: RulerProps,
  isExact: boolean,
): number {
  const stepped = clampNumber(
    Number((Math.round(value / props.stepValue) * props.stepValue).toFixed(6)),
    props.minValue,
    props.maxValue,
  );
  const { detentValue } = props;
  const isNearDetent =
    detentValue !== null &&
    Math.abs(stepped - detentValue) < getDetentRange(props);
  return !isExact && isNearDetent ? detentValue : stepped;
}

/** The next round value in the shown unit, up or down. */
export function getNudgedValue(
  value: number,
  direction: -1 | 1,
  { toTyped, fromTyped, buttonStep }: RulerProps['typedInput'],
): number {
  const typed = toTyped(value);
  // More than the rounding in getSteppedValue, or a press gives the same value again.
  const rest = 1e-4;
  const next =
    direction > 0
      ? Math.floor(typed / buttonStep + rest) * buttonStep + buttonStep
      : Math.ceil(typed / buttonStep - rest) * buttonStep - buttonStep;
  return fromTyped(next);
}

/** Past an end, the needle follows the finger with more and more resistance. */
export function getResistedValue(
  rawValue: number,
  props: RulerProps,
  rulerWidthCssPx: number,
): number {
  const cssPxPerValue = getCssPxPerValue(props);
  const resist = (distanceCssPx: number) =>
    ((1 - 1 / ((distanceCssPx * 0.55) / rulerWidthCssPx + 1)) *
      rulerWidthCssPx) /
    cssPxPerValue;
  const { minValue, maxValue } = props;
  if (rawValue < minValue)
    return minValue - resist((minValue - rawValue) * cssPxPerValue);
  if (rawValue > maxValue)
    return maxValue + resist((rawValue - maxValue) * cssPxPerValue);
  return rawValue;
}
