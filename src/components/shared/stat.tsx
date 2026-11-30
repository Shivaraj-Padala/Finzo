import * as React from 'react'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

/**
 * Percentage change pill. `goodWhen` decides colouring: for spending, "down" is good.
 */
export function Delta({
  value,
  goodWhen = 'up',
  suffix,
  className,
}: {
  value: number | null
  goodWhen?: 'up' | 'down'
  suffix?: string
  className?: string
}) {
  if (value === null || !Number.isFinite(value)) {
    return <span className={cn('text-[12px] text-muted-foreground', className)}>No comparison</span>
  }
  const rounded = Math.round(value)
  const flat = Math.abs(rounded) < 1
  const up = rounded > 0
  const good = flat ? null : goodWhen === 'up' ? up : !up
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 text-[12px] font-semibold tabular-nums',
        good === null ? 'text-muted-foreground' : good ? 'text-income' : 'text-expense',
        className,
      )}
    >
      <Icon className="size-3.5" strokeWidth={2.4} />
      {flat ? '0%' : `${Math.abs(rounded)}%`}
      {suffix && <span className="ml-0.5 font-normal text-muted-foreground">{suffix}</span>}
    </span>
  )
}

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = 'primary',
  footer,
  className,
  onClick,
}: {
  label: string
  value: React.ReactNode
  icon: React.ComponentType<{ className?: string }>
  tone?: 'primary' | 'income' | 'expense' | 'warning' | 'info'
  footer?: React.ReactNode
  className?: string
  onClick?: () => void
}) {
  const toneClass = {
    primary: 'bg-primary-soft text-primary',
    income: 'bg-income-soft text-income',
    expense: 'bg-expense-soft text-expense',
    warning: 'bg-warning-soft text-warning',
    info: 'bg-info-soft text-info',
  }[tone]
  const Comp = onClick ? 'button' : 'div'
  return (
    <Card className={cn('p-0', onClick && 'transition-colors hover:bg-accent/40', className)}>
      <Comp
        type={onClick ? 'button' : undefined}
        onClick={onClick}
        className="flex h-full w-full flex-col gap-3 p-4 text-left"
      >
        <div className="flex items-center gap-2">
          <span className={cn('flex size-7 items-center justify-center rounded-lg [&_svg]:size-4', toneClass)}>
            <Icon />
          </span>
          <span className="truncate text-[13px] font-medium text-muted-foreground">{label}</span>
        </div>
        <div className="min-w-0">
          <div className="truncate text-xl font-semibold tracking-tight sm:text-[22px]">{value}</div>
          {footer && <div className="mt-1 line-clamp-2 text-[12px] leading-snug">{footer}</div>}
        </div>
      </Comp>
    </Card>
  )
}
