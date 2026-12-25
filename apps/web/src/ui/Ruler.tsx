// The scale that the user drags to change a number: fixed needle, marks that move under it.
import { Minus, Plus } from 'lucide-react';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { createRulerPainter, type RulerPainter } from './drawRuler.ts';
import { getPadCloseDurationMs, NumberPad } from './NumberPad.tsx';
import {
  createRulerMotion,
  KEY_COMMIT_DELAY_MS,
  type RulerMotion,
} from './rulerMotion.ts';

export interface RulerProps {
  name: string;
  value: number;
  minValue: number;
  maxValue: number;
  stepValue: number;
  defaultValue: number;
  /** null: the needle does not stop anywhere. */
  detentValue: number | null;
  labelledValues: readonly number[];
  /** null: the Ruler picks a width for its range. */
  cssPxPerValue: number | null;
  formatValue: (value: number) => string;
  /** For the plus and minus buttons and the Number Pad, which show another unit such as mm. */
  typedInput: {
    unitLabel: string;
    decimalCount: number;
    buttonStep: number;
    toTyped: (value: number) => number;
    fromTyped: (typedValue: number) => number;
  };
  onChange: (value: number) => void;
  onCommit: () => void;
}

// A held button repeats after the first delay, then at this pace.
const HOLD_DELAY_MS = 400;
const REPEAT_INTERVAL_MS = 70;
const FAST_KEY_STEPS = 10;

interface Engine {
  motion: RulerMotion;
  painter: RulerPainter;
}

/** Makes the painter and the motion for the slider element, and keeps them up to date. */
function useRulerEngine(
  sliderRef: RefObject<HTMLDivElement | null>,
  props: RulerProps,
): RefObject<Engine | null> {
  const propsRef = useRef(props);
  const engineRef = useRef<Engine | null>(null);
  // Declared before the other effects, so that they read the new props.
  useLayoutEffect(() => {
    propsRef.current = props;
  });
  useLayoutEffect(() => {
    const slider = sliderRef.current!;
    const getProps = () => propsRef.current;
    const painter = createRulerPainter(
      slider,
      slider.querySelector('canvas')!,
      getProps,
    );
    const motion = createRulerMotion(slider, painter, getProps);
    engineRef.current = { motion, painter };
    const stopWatching = watchSlider(slider, engineRef.current);
    return () => {
      stopWatching();
      motion.destroy();
      painter.destroy();
    };
  }, [sliderRef]);
  useLayoutEffect(() => engineRef.current?.motion.sync(), [props.value]);
  return engineRef;
}

function watchSlider(slider: HTMLElement, { motion, painter }: Engine) {
  const resizeObserver = new ResizeObserver(() => motion.sync());
  resizeObserver.observe(slider);
  const darkScheme = matchMedia('(prefers-color-scheme: dark)');
  const onSchemeChange = () => {
    painter.forgetColor();
    motion.sync();
  };
  darkScheme.addEventListener('change', onSchemeChange);
  // React adds wheel listeners as passive, and then the page would scroll too.
  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    motion.turnWheel(event.deltaX || event.deltaY);
  };
  slider.addEventListener('wheel', onWheel, { passive: false });
  return () => {
    resizeObserver.disconnect();
    darkScheme.removeEventListener('change', onSchemeChange);
    slider.removeEventListener('wheel', onWheel);
  };
}

/** Plus or minus. A hold repeats, and the whole hold is one History Step. */
function StepButton({
  direction,
  engineRef,
  onCommit,
}: {
  direction: -1 | 1;
  engineRef: RefObject<Engine | null>;
  onCommit: () => void;
}) {
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [isHeld, setIsHeld] = useState(false);
  const isHeldRef = useRef(false);
  const name = direction < 0 ? 'Decrease' : 'Increase';
  const Icon = direction < 0 ? Minus : Plus;
  const clearTimers = () => timers.current.forEach(clearTimeout);
  useEffect(() => clearTimers, []);

  const release = () => {
    clearTimers();
    if (!isHeldRef.current) return;
    isHeldRef.current = false;
    setIsHeld(false);
    onCommit();
  };
  const press = (event: PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    release();
    isHeldRef.current = true;
    setIsHeld(true);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // The pointer is already gone. The release events still end the hold.
    }
    const nudge = () => engineRef.current?.motion.nudge(direction);
    nudge();
    const repeat = () => {
      timers.current = [
        setTimeout(() => {
          nudge();
          repeat();
        }, REPEAT_INTERVAL_MS),
      ];
    };
    timers.current = [setTimeout(repeat, HOLD_DELAY_MS)];
  };

  return (
    <button
      type="button"
      className={`grid h-11 w-9 flex-none touch-none place-items-center rounded-[10px] [transition:background_.12s,transform_.12s_var(--ease-app)] active:bg-surface-pressed active:text-ink ${isHeld ? 'bg-surface-pressed text-ink' : 'text-ink-muted'}`}
      aria-label={name}
      title={name}
      onPointerDown={press}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        engineRef.current?.motion.nudge(direction);
        engineRef.current?.motion.commitLater(KEY_COMMIT_DELAY_MS);
      }}
    >
      <Icon aria-hidden="true" className="!size-[18px]" />
    </button>
  );
}

/** The Number Pad lives in the Toolbar, above the tools. */
function useNumberPad(sliderRef: RefObject<HTMLDivElement | null>) {
  const [padHost, setPadHost] = useState<Element | null>(null);
  const [isClosing, setIsClosing] = useState(false);
  useEffect(() => {
    if (!isClosing) return;
    const timer = setTimeout(() => {
      setPadHost(null);
      setIsClosing(false);
    }, getPadCloseDurationMs());
    return () => clearTimeout(timer);
  }, [isClosing]);
  return {
    padHost,
    isClosing,
    open() {
      if (!padHost)
        setPadHost(sliderRef.current?.closest('[data-toolbar]') ?? null);
    },
    close() {
      setIsClosing(true);
      sliderRef.current
        ?.querySelector<HTMLElement>('[data-ruler-value]')
        ?.focus({ preventScroll: true });
    },
  };
}

function getArrowStep(key: string): number {
  if (key === 'ArrowLeft' || key === 'ArrowDown') return -1;
  if (key === 'ArrowRight' || key === 'ArrowUp') return 1;
  return 0;
}

const SLIDER_CLASS =
  'relative h-11 min-w-0 flex-1 cursor-ew-resize touch-none overflow-hidden text-ink ruler-fade';

function RulerValue({ text, onOpen }: { text: string; onOpen: () => void }) {
  return (
    <span
      data-ruler-value
      className="absolute top-0 left-1/2 [transform:translateX(-50%)] cursor-text rounded-[6px] px-2 font-mono text-[13px] leading-[18px] font-medium tracking-[.02em] whitespace-nowrap text-brand tabular-nums hover:bg-surface-pressed"
      role="button"
      tabIndex={0}
      aria-label="Type a value"
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        event.stopPropagation();
        onOpen();
      }}
    >
      {text}
    </span>
  );
}

function getSliderHandlers(
  engineRef: RefObject<Engine | null>,
  props: RulerProps,
) {
  const end = (event: PointerEvent<HTMLDivElement>) =>
    engineRef.current?.motion.endDrag(
      event.clientX,
      event.type === 'pointerup',
    );
  return {
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      if ((event.target as Element).closest('[data-ruler-value]')) return;
      engineRef.current?.motion.startDrag(event.pointerId, event.clientX);
    },
    onPointerMove: (event: PointerEvent<HTMLDivElement>) =>
      engineRef.current?.motion.moveDrag(event.clientX),
    onPointerUp: end,
    onPointerCancel: end,
    onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
      const step = getArrowStep(event.key);
      if (event.target !== event.currentTarget || !step) return;
      event.preventDefault();
      const stepCount = event.shiftKey ? FAST_KEY_STEPS : 1;
      const motion = engineRef.current?.motion;
      motion?.setValue(props.value + step * props.stepValue * stepCount);
      motion?.commitLater(KEY_COMMIT_DELAY_MS);
    },
  };
}

export function Ruler(props: RulerProps) {
  const sliderRef = useRef<HTMLDivElement>(null);
  const engineRef = useRulerEngine(sliderRef, props);
  const pad = useNumberPad(sliderRef);
  const valueText = props.formatValue(props.value);
  return (
    <div className="flex h-11 flex-none items-center gap-1">
      <StepButton
        direction={-1}
        engineRef={engineRef}
        onCommit={props.onCommit}
      />
      <div
        ref={sliderRef}
        className={SLIDER_CLASS}
        role="slider"
        tabIndex={0}
        aria-label={props.name}
        aria-valuemin={props.minValue}
        aria-valuemax={props.maxValue}
        aria-valuenow={props.value}
        aria-valuetext={valueText}
        {...getSliderHandlers(engineRef, props)}
      >
        <canvas
          className="absolute top-0 left-0 block size-full"
          aria-hidden="true"
        />
        <span className="absolute top-5 left-1/2 z-1 -ml-px h-6 w-0.5 rounded-[2px] bg-brand" />
        <RulerValue text={valueText} onOpen={pad.open} />
      </div>
      <StepButton
        direction={1}
        engineRef={engineRef}
        onCommit={props.onCommit}
      />
      {pad.padHost &&
        createPortal(
          // Without the role and name once it closes, so that nothing finds a closing pad.
          <div className={pad.isClosing ? 'number-pad-closing' : 'contents'}>
            <NumberPad
              ruler={props}
              setValue={(value) =>
                engineRef.current?.motion.setValue(value, true)
              }
              restoreValue={(value) => engineRef.current?.motion.change(value)}
              onClose={pad.close}
            />
          </div>,
          pad.padHost,
        )}
    </div>
  );
}
