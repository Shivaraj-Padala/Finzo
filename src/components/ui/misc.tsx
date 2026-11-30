import * as React from 'react'
import { Label as LabelPrimitive, Separator as SeparatorPrimitive, Switch as SwitchPrimitive } from 'radix-ui'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

export function Label({ className, ...props }: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
      data-slot="label"
      className={cn('flex select-none items-center gap-2 text-[13px] font-medium text-foreground/85', className)}
      {...props}
    />
  )
}

export function Separator({
  className,
  orientation = 'horizontal',
  decorative = true,
  ...props
}: React.ComponentProps<typeof SeparatorPrimitive.Root>) {
  return (
    <SeparatorPrimitive.Root
      data-slot="separator"
      decorative={decorative}
      orientation={orientation}
      className={cn(
        'shrink-0 bg-border data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-px',
        className,
      )}
      {...props}
    />
  )
}

export function Switch({ className, ...props }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        'peer inline-flex h-[26px] w-[44px] shrink-0 items-center rounded-full border border-transparent shadow-xs transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary data-[state=unchecked]:bg-input dark:data-[state=unchecked]:bg-input/80',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="pointer-events-none block size-[22px] rounded-full bg-white shadow-sm ring-0 transition-transform data-[state=checked]:translate-x-[19px] data-[state=unchecked]:translate-x-px" />
    </SwitchPrimitive.Root>
  )
}

export const badgeVariants = cva(
  'inline-flex w-fit shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold leading-4 [&_svg]:size-3',
  {
    variants: {
      variant: {
        default: 'bg-primary-soft text-primary',
        secondary: 'bg-secondary text-secondary-foreground',
        outline: 'border text-muted-foreground',
        income: 'bg-income-soft text-income',
        expense: 'bg-expense-soft text-expense',
        warning: 'bg-warning-soft text-warning',
        info: 'bg-info-soft text-info',
        muted: 'bg-muted text-muted-foreground',
      },
    },
    defaultVariants: { variant: 'default' },
  },
)

export function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />
}

export function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="skeleton" className={cn('animate-pulse rounded-xl bg-muted', className)} {...props} />
}

type ProgressTone = 'primary' | 'income' | 'expense' | 'warning' | 'auto'

/** Thin progress bar. `tone="auto"` turns amber at 80% and red at 100%. */
export function Progress({
  value,
  tone = 'primary',
  className,
  indicatorClassName,
  style,
}: {
  value: number
  tone?: ProgressTone
  className?: string
  indicatorClassName?: string
  style?: React.CSSProperties
}) {
  const pct = Math.max(0, Math.min(100, value))
  const resolved = tone === 'auto' ? (value >= 100 ? 'expense' : value >= 80 ? 'warning' : 'primary') : tone
  const colors: Record<Exclude<ProgressTone, 'auto'>, string> = {
    primary: 'bg-primary',
    income: 'bg-income',
    expense: 'bg-expense',
    warning: 'bg-warning',
  }
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className={cn('h-2 w-full overflow-hidden rounded-full bg-muted', className)}
    >
      <div
        className={cn('h-full rounded-full transition-[width] duration-500 ease-out', colors[resolved], indicatorClassName)}
        style={{ width: `${pct}%`, ...style }}
      />
    </div>
  )
}
