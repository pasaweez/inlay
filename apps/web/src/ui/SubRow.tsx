// The line above a tool: its name, or small buttons.
import type { ReactNode, Ref } from 'react';

export function SubRow({
  children,
  ref,
}: {
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
}) {
  return (
    <div ref={ref} className="relative flex h-10 items-center justify-center">
      {children}
    </div>
  );
}

export function SubText({
  children,
  ...props
}: {
  children: ReactNode;
  'aria-live'?: 'polite';
}) {
  return (
    <span
      className="flex-1 overflow-hidden text-left text-[13px] text-ellipsis whitespace-nowrap text-ink-muted"
      {...props}
    >
      {children}
    </span>
  );
}

export const LINK_CLASS =
  'relative z-1 grid h-10 place-items-center rounded-[10px] px-2 text-[13px] leading-none font-medium text-brand';

export const TOOL_ROW_CLASS =
  'relative flex h-11 flex-none items-center [justify-content:safe_center] gap-2 overflow-x-auto [scrollbar-width:none]';
