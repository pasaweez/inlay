import { cn } from 'cn';
import type { ComponentProps } from 'react';

// From shadcn/ui. Its default look is replaced by the text field of the old app (`.card .tx`).
export function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input
      data-slot="input"
      className={cn(
        'h-11 w-full rounded-[10px] border border-line bg-surface-raised px-3 text-[16px]',
        className,
      )}
      {...props}
    />
  );
}
