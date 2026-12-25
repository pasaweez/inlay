// The app's own keypad. It shows each typed value on the Sheet at once.
import { Delete } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { clampNumber } from '../domain/numbers.ts';
import { isMotionReduced } from '../drawing/motion.ts';
import { typeKey, type PadKey, type PadText } from './numberPadText.ts';
import type { RulerProps } from './Ruler.tsx';

const CLOSE_DURATION_MS = 140;
// Longer than any delay between a press and its click.
const BLOCK_TAP_MS = 700;
const PRESS_LOOK_MS = 120;

/** A tap outside must not press what is under the finger, so the rest of that tap is eaten. */
function blockNextTap(): void {
  const types = ['pointerup', 'mouseup', 'touchend', 'click'];
  const eat = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    if (event.type === 'click') stopBlocking();
  };
  const stopBlocking = () =>
    types.forEach((type) => document.removeEventListener(type, eat, true));
  types.forEach((type) => document.addEventListener(type, eat, true));
  setTimeout(stopBlocking, BLOCK_TAP_MS);
}

function getPadKey(event: KeyboardEvent, props: RulerProps): PadKey | null {
  if (/^[0-9]$/.test(event.key)) return event.key as PadKey;
  if (event.key === 'Enter') return 'done';
  if (event.key === 'Escape') return 'cancel';
  if (event.key === 'Backspace') return 'delete';
  if ((event.key === '.' || event.key === ',') && hasDecimals(props))
    return '.';
  if (event.key === '-' && props.minValue < 0) return 'negate';
  return null;
}

const hasDecimals = (props: RulerProps) => props.typedInput.decimalCount > 0;

/** The range in the shown unit, with the digits that it shows. */
function getTypedRange({ minValue, maxValue, typedInput }: RulerProps) {
  const rounded = (value: number) =>
    Number(typedInput.toTyped(value).toFixed(typedInput.decimalCount));
  return { min: rounded(minValue), max: rounded(maxValue), rounded };
}

export interface NumberPadProps {
  ruler: RulerProps;
  /** Sets an exact value, past the Ruler Detent. */
  setValue: (value: number) => void;
  /** Sets the value without rounding, to bring back the old one. */
  restoreValue: (value: number) => void;
  onClose: () => void;
}

/** The typed text, and what each key does with it. */
function useTyping(props: NumberPadProps) {
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });
  const [startValue] = useState(props.ruler.value);
  const [padText, setPadText] = useState<PadText>(() => ({
    text: String(getTypedRange(props.ruler).rounded(props.ruler.value)),
    isFresh: true,
  }));
  const padTextRef = useRef(padText);
  const isDoneRef = useRef(false);

  const apply = useCallback((text: string) => {
    const { ruler, setValue } = latest.current;
    const typed = parseFloat(text);
    const { min, max } = getTypedRange(ruler);
    if (Number.isFinite(typed))
      setValue(ruler.typedInput.fromTyped(clampNumber(typed, min, max)));
  }, []);

  const finish = useCallback(
    (isKept: boolean) => {
      if (isDoneRef.current) return;
      isDoneRef.current = true;
      const { ruler, restoreValue, onClose } = latest.current;
      if (!isKept) {
        if (ruler.value !== startValue) restoreValue(startValue);
      } else {
        apply(padTextRef.current.text);
        if (latest.current.ruler.value !== startValue)
          latest.current.ruler.onCommit();
      }
      onClose();
    },
    [apply, startValue],
  );

  const press = useCallback(
    (key: PadKey) => {
      if (key === 'done' || key === 'cancel') return finish(key === 'done');
      const { decimalCount } = latest.current.ruler.typedInput;
      const next = typeKey(padTextRef.current, key, {
        decimalCount,
        canBeNegative: latest.current.ruler.minValue < 0,
      });
      if (!next) return;
      padTextRef.current = next;
      setPadText(next);
      apply(next.text);
    },
    [apply, finish],
  );

  return { padText, press, finish, latest };
}

/** The pad takes its keys before all other shortcuts, and closes on a tap outside. */
function useOutsideAndKeys(
  padElement: HTMLDivElement | null,
  { press, finish, latest }: ReturnType<typeof useTyping>,
): void {
  useEffect(() => {
    if (!padElement) return;
    const onKey = (event: KeyboardEvent) => {
      const key = getPadKey(event, latest.current.ruler);
      if (!key) return;
      event.preventDefault();
      event.stopPropagation();
      press(key);
    };
    const onOutside = (event: PointerEvent) => {
      if (padElement.contains(event.target as Node)) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      blockNextTap();
      finish(true);
    };
    addEventListener('keydown', onKey, true);
    // Later, so that the tap that opens the pad does not close it.
    const timer = setTimeout(() =>
      document.addEventListener('pointerdown', onOutside, true),
    );
    return () => {
      clearTimeout(timer);
      removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onOutside, true);
    };
  }, [padElement, press, finish, latest]);
}

function PadButton(props: {
  padKey: PadKey;
  label?: string;
  isFunctionKey?: boolean;
  press: (key: PadKey) => void;
  children: ReactNode;
}) {
  const [isPressed, setIsPressed] = useState(false);
  const surface = props.isFunctionKey
    ? 'bg-surface-pressed'
    : 'bg-surface-raised [box-shadow:0_0_0_1px_var(--line)_inset]';
  return (
    <button
      type="button"
      className={`grid touch-manipulation place-items-center rounded-[10px] text-[20px] font-medium tabular-nums [transition:background_.1s,transform_.1s_var(--ease-app)] active:[transform:scale(.96)] ${surface} ${isPressed ? '!bg-line [transform:scale(.95)]' : ''}`}
      aria-label={props.label}
      onPointerDown={(event) => {
        event.preventDefault();
        setIsPressed(true);
        setTimeout(() => setIsPressed(false), PRESS_LOOK_MS);
        props.press(props.padKey);
      }}
    >
      {props.children}
    </button>
  );
}

function PadKeys({
  ruler,
  press,
}: {
  ruler: RulerProps;
  press: (key: PadKey) => void;
}) {
  const digit = (key: PadKey) => (
    <PadButton key={key} padKey={key} label={key} press={press}>
      {key}
    </PadButton>
  );
  const sign =
    ruler.minValue < 0 ? (
      <PadButton padKey="negate" label="±" isFunctionKey press={press}>
        ±
      </PadButton>
    ) : null;
  const point = hasDecimals(ruler) ? (
    <PadButton padKey="." label="." isFunctionKey press={press}>
      .
    </PadButton>
  ) : (
    <span />
  );
  return (
    <div className="mx-auto grid min-h-0 w-full max-w-[528px] auto-rows-[minmax(0,1fr)] grid-cols-3 gap-1.5">
      {(['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const).map(digit)}
      {sign ?? point}
      {digit('0')}
      <PadButton padKey="delete" label="Delete" isFunctionKey press={press}>
        <Delete aria-hidden="true" />
      </PadButton>
    </div>
  );
}

function PadValue({
  padText,
  unitLabel,
}: {
  padText: PadText;
  unitLabel: string;
}) {
  return (
    <output
      className="flex items-center text-[20px] font-medium whitespace-nowrap text-brand tabular-nums font-mono"
      aria-live="polite"
    >
      <span
        className={
          padText.isFresh
            ? 'rounded-[4px] bg-[color-mix(in_srgb,var(--brand)_18%,transparent)] px-0.5'
            : ''
        }
      >
        {padText.text || '0'}
      </span>
      <i className="mr-[3px] ml-px h-[22px] w-0.5 animate-[bl_1s_steps(1)_infinite] bg-brand" />
      {unitLabel && (
        <span className="ml-1 text-[13px] font-normal text-ink-muted">
          {unitLabel}
        </span>
      )}
    </output>
  );
}

function PadHeader({
  ruler,
  padText,
  press,
}: {
  ruler: RulerProps;
  padText: PadText;
  press: (key: PadKey) => void;
}) {
  const { unitLabel } = ruler.typedInput;
  const { min, max } = getTypedRange(ruler);
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
      <div className="min-w-0 text-[13px] leading-[1.2] font-medium text-ink">
        {ruler.name}
        <small className="block font-mono text-[11px] font-normal text-ink-muted">
          {`${min} to ${max}${unitLabel ? ` ${unitLabel}` : ''}`}
        </small>
      </div>
      <PadValue padText={padText} unitLabel={unitLabel} />
      <button
        type="button"
        data-pad-done
        className="h-9 justify-self-end rounded-full bg-solid px-4 text-[15px] font-medium text-solid-ink"
        onPointerDown={(event) => {
          event.preventDefault();
          press('done');
        }}
      >
        Done
      </button>
    </div>
  );
}

const PAD_CLASS =
  'absolute inset-x-0 bottom-0 z-30 grid h-[calc(250px+env(safe-area-inset-bottom))] grid-rows-[48px_minmax(0,1fr)] gap-1.5 border-t border-line bg-surface px-4 pt-1.5 pb-[calc(env(safe-area-inset-bottom)+8px)] animate-[pu_.16s_var(--ease-app)] wide:h-[320px]';

export function NumberPad(props: NumberPadProps) {
  const typing = useTyping(props);
  const [padElement, setPadElement] = useState<HTMLDivElement | null>(null);
  useOutsideAndKeys(padElement, typing);
  const takeElement = useCallback((element: HTMLDivElement | null) => {
    element
      ?.querySelector<HTMLElement>('[data-pad-done]')
      ?.focus({ preventScroll: true });
    setPadElement(element);
  }, []);
  return (
    <div
      ref={takeElement}
      className={PAD_CLASS}
      role="dialog"
      aria-label={`Type ${props.ruler.name}`}
    >
      <PadHeader
        ruler={props.ruler}
        padText={typing.padText}
        press={typing.press}
      />
      <PadKeys ruler={props.ruler} press={typing.press} />
    </div>
  );
}

export const getPadCloseDurationMs = () =>
  isMotionReduced() ? 0 : CLOSE_DURATION_MS;
