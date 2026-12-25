// A row of choices where one is pressed. Old class `seg`.
export function SegmentedControl<Value extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: Value; label: string }[];
  value: Value;
  onChange: (value: Value) => void;
}) {
  return (
    <div className="inline-grid grid-flow-col rounded-full bg-surface-pressed p-[3px]">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className="h-9 rounded-full px-4 text-[13px] text-ink-muted aria-pressed:bg-surface-raised aria-pressed:text-ink aria-pressed:[box-shadow:0_1px_2px_rgba(0,0,0,.15)]"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
