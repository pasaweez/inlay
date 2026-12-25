import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';
import type { ComponentProps } from 'react';

const PILL =
  'inline-flex h-11 items-center gap-2 rounded-full border px-4 text-[15px] disabled:opacity-40';

// From shadcn/ui. Its default looks are replaced by the looks of the old app.
export const buttonVariants = cva('', {
  variants: {
    variant: {
      // Old class `ib`: an icon in the top bar.
      icon: 'grid size-11 place-items-center rounded-[12px] disabled:cursor-default disabled:opacity-30',
      // Old class `cta`: a 44px tap area around a 36px pill, which is its <span>.
      cta: 'grid h-11 place-items-center pl-1 [&>span]:flex [&>span]:h-9 [&>span]:min-w-20 [&>span]:items-center [&>span]:justify-center [&>span]:rounded-full [&>span]:bg-solid [&>span]:px-4 [&>span]:text-[15px] [&>span]:font-medium [&>span]:text-solid-ink disabled:[&>span]:opacity-35',
      // Old classes `bt` and `bt solid`.
      outline: `${PILL} border-line`,
      solid: `${PILL} border-transparent bg-solid text-solid-ink`,
      // Old class `x`: the round close button.
      close: 'grid size-11 place-items-center rounded-full bg-surface-pressed',
    },
  },
});

export function Button({
  className,
  variant,
  type = 'button',
  ...props
}: ComponentProps<'button'> & VariantProps<typeof buttonVariants>) {
  return (
    <button
      data-slot="button"
      type={type}
      className={cn(buttonVariants({ variant }), className)}
      {...props}
    />
  );
}
