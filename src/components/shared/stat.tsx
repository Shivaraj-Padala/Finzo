import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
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
