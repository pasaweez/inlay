// One side of the Edge Allowance: minus, value, plus. Arrows, Home, and End work too.
import { Minus, Plus } from 'lucide-react';
import type { KeyboardEvent, MouseEvent } from 'react';

const STEP_MM = 0.5;
export const MAX_EDGE_MM = 6;

const roundToStep = (valueMm: number) =>
  Math.min(MAX_EDGE_MM, Math.max(0, Math.round(valueMm / STEP_MM) * STEP_MM));

const KEY_STEPS: Record<string, number> = {
  ArrowUp: 1,
  ArrowRight: 1,
  ArrowDown: -1,
  ArrowLeft: -1,
};

export function EdgeStepper({
  name,
  valueMm,
  onChange,
}: {
  name: string;
  valueMm: number;
  onChange: (valueMm: number) => void;
}) {
  const labelId = `edge-${name.toLowerCase()}`;
  const change = (newValueMm: number) => onChange(roundToStep(newValueMm));
  const onKeyDown = (event: KeyboardEvent) => {
    let newValueMm: number;
    if (event.key in KEY_STEPS)
      newValueMm = valueMm + KEY_STEPS[event.key] * STEP_MM;
    else if (event.key === 'Home') newValueMm = 0;
    else if (event.key === 'End') newValueMm = MAX_EDGE_MM;
    else return;
    event.preventDefault();
    change(newValueMm);
  };
  const stepButton = (direction: -1 | 1) => {
    const Icon = direction < 0 ? Minus : Plus;
    return (
      <button
        type="button"
        className="grid h-[42px] w-11 place-items-center text-ink"
        aria-label={direction < 0 ? 'Less' : 'More'}
        tabIndex={-1}
        onClick={(event: MouseEvent<HTMLButtonElement>) => {
          event.currentTarget.parentElement!.focus();
          change(valueMm + direction * STEP_MM);
        }}
      >
        <Icon aria-hidden="true" className="size-[18px]" />
      </button>
    );
  };
  return (
    <div className="grid gap-1">
      <span id={labelId} className="text-[12px] text-ink-muted">
        {name}
      </span>
      <div
        className="flex h-11 items-center rounded-[12px] border border-line focus-within:[box-shadow:0_0_0_2px_var(--brand)]"
        role="spinbutton"
        tabIndex={0}
        aria-labelledby={labelId}
        aria-valuemin={0}
        aria-valuemax={MAX_EDGE_MM}
        aria-valuenow={valueMm}
        aria-valuetext={`${name} edge, ${valueMm} millimetres`}
        onKeyDown={onKeyDown}
      >
        {stepButton(-1)}
        <output className="flex-1 text-center font-mono text-[14px] leading-none font-medium">
          {valueMm.toFixed(1)} mm
        </output>
        {stepButton(1)}
      </div>
    </div>
  );
}
