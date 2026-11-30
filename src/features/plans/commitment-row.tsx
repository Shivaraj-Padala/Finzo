import { CircleCheck, CreditCard, Landmark, MoreHorizontal } from 'lucide-react'
import { IconBadge } from '@/components/shared/icon-badge'
import { getIcon } from '@/components/shared/icons'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/misc'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useRefData } from '@/features/data/ref-data'
import { formatDate, formatDueIn } from '@/lib/dates'
import { cn } from '@/lib/utils'
import type { Commitment } from './commitments'
import { usePaymentActions } from './payment-sheet'

export function DueBadge({ c }: { c: Commitment }) {
  if (c.flow === 'income') {
    if (c.state === 'overdue') return <Badge variant="warning">Awaiting · {-c.daysUntil}d</Badge>
    if (c.state === 'due_today') return <Badge variant="warning">Expected today</Badge>
    return <Badge variant="muted">{formatDueIn(c.dueDate).replace('Due', 'Expected').replace(/^In /, 'Expected in ')}</Badge>
  }
  if (c.state === 'missed') return <Badge variant="expense">Missed</Badge>
  if (c.state === 'overdue') return <Badge variant="expense">{formatDueIn(c.dueDate)}</Badge>
  if (c.state === 'due_today') return <Badge variant="warning">Due today</Badge>
  if (c.daysUntil <= Math.max(3, c.reminderDays)) return <Badge variant="warning">{formatDueIn(c.dueDate)}</Badge>
  return <Badge variant="muted">{formatDueIn(c.dueDate)}</Badge>
}

/** Date tile (day + month) used for schedules. */
export function DateTile({ date, tone = 'default' }: { date: string; tone?: 'default' | 'danger' | 'warning' }) {
  return (
    <div
      className={cn(
        'flex size-11 shrink-0 flex-col items-center justify-center rounded-[14px] border leading-none',
        tone === 'danger' && 'border-expense/25 bg-expense-soft text-expense',
        tone === 'warning' && 'border-warning/30 bg-warning-soft text-warning',
        tone === 'default' && 'bg-surface/70',
      )}
    >
      <span className="text-[16px] font-bold tabular-nums">{Number(date.slice(8, 10))}</span>
      <span className="mt-0.5 text-[10px] font-semibold uppercase opacity-70">{formatDate(date, { month: 'short' })}</span>
    </div>
  )
}

export function CommitmentRow({ c, showIcon = false, compact = false }: { c: Commitment; showIcon?: boolean; compact?: boolean }) {
  const { money, categoryMap } = useRefData()
  const { settle, skip, markMissed } = usePaymentActions()
  const cat = c.categoryId ? categoryMap.get(c.categoryId) : undefined
  const isIncome = c.flow === 'income'
  const urgent = c.state === 'overdue' || c.state === 'missed'
  const actionLabel = c.source === 'card' ? 'Pay bill' : isIncome ? 'Received' : 'Paid'

  return (
    <div className="flex items-center gap-3 rounded-xl px-2 py-2.5">
      {showIcon ? (
        c.source === 'card' ? (
          <IconBadge icon={CreditCard} color="blue" />
        ) : c.source === 'loan' ? (
          <IconBadge icon={Landmark} color="indigo" />
        ) : (
          <IconBadge icon={getIcon(cat?.icon)} color={cat?.color ?? 'slate'} />
        )
      ) : (
        <DateTile date={c.dueDate} tone={urgent ? 'danger' : c.state === 'due_today' ? 'warning' : 'default'} />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-medium">{c.name}</p>
        <div className="mt-0.5 flex items-center gap-1.5">
          <DueBadge c={c} />
          {!compact && <span className="truncate text-[12px] text-muted-foreground">{c.detail}</span>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <div className="text-right">
          <p className={cn('text-[15px] font-semibold tabular-nums', isIncome && 'text-income')}>
            {c.isVariable && '~'}
            {money.format(c.amount)}
          </p>
        </div>
        {c.source === 'card' || compact ? (
          <Button size="icon-sm" variant="ghost" aria-label={actionLabel} onClick={() => settle(c)} className="text-primary">
            <CircleCheck className="size-[18px]" />
          </Button>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon-sm" variant="ghost" aria-label={`Actions for ${c.name}`}>
                <MoreHorizontal className="size-[18px]" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={() => settle(c)}>
                <CircleCheck className="text-primary" /> {isIncome ? 'Mark as received' : 'Mark as paid'}
              </DropdownMenuItem>
              {c.source === 'recurring' && (
                <DropdownMenuItem onSelect={() => void skip(c)}>{isIncome ? "Didn't receive (skip)" : 'Skip this one'}</DropdownMenuItem>
              )}
              {!isIncome && c.state !== 'upcoming' && c.state !== 'missed' && (
                <DropdownMenuItem destructive onSelect={() => void markMissed(c)}>
                  Mark as missed
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  )
}
