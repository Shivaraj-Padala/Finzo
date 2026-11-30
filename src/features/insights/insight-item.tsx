import { cn } from '@/lib/utils'
import type { Insight } from './engine'

const TONE: Record<Insight['tone'], string> = {
  positive: 'bg-income-soft text-income',
  negative: 'bg-expense-soft text-expense',
  warning: 'bg-warning-soft text-warning',
  info: 'bg-info-soft text-info',
  neutral: 'bg-primary-soft text-primary',
}

export function InsightItem({ insight, className }: { insight: Insight; className?: string }) {
  const Icon = insight.icon
  return (
    <div className={cn('flex items-start gap-3 py-3', className)}>
      <span className={cn('mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl', TONE[insight.tone])}>
        <Icon className="size-[18px]" />
      </span>
      <div className="min-w-0">
        <p className="text-[14.5px] leading-snug font-medium">{insight.title}</p>
        {insight.detail && <p className="mt-0.5 text-[13px] text-muted-foreground">{insight.detail}</p>}
      </div>
    </div>
  )
}
