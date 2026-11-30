import * as React from 'react'
import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui'
import { cn } from '@/lib/utils'

export interface SegmentedOption<T extends string> {
  value: T
  label: React.ReactNode
  icon?: React.ComponentType<{ className?: string }>
  /** Tailwind classes applied when this option is active (e.g. income/expense tints). */
  activeClassName?: string
}

/** iOS-style segmented control. Always has exactly one selected value. */
export function Segmented<T extends string>({
  value,
  onValueChange,
  options,
  className,
  size = 'default',
  'aria-label': ariaLabel,
}: {
  value: T
  onValueChange: (value: T) => void
  options: readonly SegmentedOption<T>[]
  className?: string
  size?: 'default' | 'sm'
  'aria-label'?: string
}) {
  return (
    <ToggleGroupPrimitive.Root
      type="single"
      value={value}
      aria-label={ariaLabel}
      onValueChange={(v) => {
        if (v) onValueChange(v as T)
      }}
      className={cn('flex w-full rounded-xl bg-muted p-1', className)}
    >
      {options.map((opt) => {
        const Icon = opt.icon
        return (
          <ToggleGroupPrimitive.Item
            key={opt.value}
            value={opt.value}
            className={cn(
              'flex flex-1 items-center justify-center gap-1.5 rounded-lg font-medium text-muted-foreground transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-sm dark:data-[state=on]:bg-surface',
              size === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-9 px-3 text-sm',
              value === opt.value && opt.activeClassName,
            )}
          >
            {Icon && <Icon className="size-4" />}
            {opt.label}
          </ToggleGroupPrimitive.Item>
        )
      })}
    </ToggleGroupPrimitive.Root>
  )
}
