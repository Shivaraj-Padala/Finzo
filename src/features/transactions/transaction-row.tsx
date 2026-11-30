import * as React from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowLeftRight, Repeat } from 'lucide-react'
import { IconBadge } from '@/components/shared/icon-badge'
import { getIcon } from '@/components/shared/icons'
import type { Transaction } from '@/db/schema'
import { useRefData } from '@/features/data/ref-data'
import { formatRelativeDay, formatTime } from '@/lib/dates'
import { cn, groupBy, round2 } from '@/lib/utils'

export function TransactionAmount({ tx, className }: { tx: Transaction; className?: string }) {
  const { money } = useRefData()
  const sign = tx.type === 'income' ? '+' : tx.type === 'expense' ? '−' : ''
  return (
    <span
      className={cn(
        'font-semibold whitespace-nowrap tabular-nums',
        tx.type === 'income' ? 'text-income' : tx.type === 'transfer' ? 'text-foreground/80' : 'text-foreground',
        className,
      )}
    >
      {sign}
      {money.format(tx.amount)}
    </span>
  )
}

export function TransactionRow({ tx, showDate = false }: { tx: Transaction; showDate?: boolean }) {
  const { categoryMap, accountMap, paymentMethodMap } = useRefData()
  const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined
  const acc = tx.accountId ? accountMap.get(tx.accountId) : undefined
  const toAcc = tx.toAccountId ? accountMap.get(tx.toAccountId) : undefined
  const method = tx.paymentMethodId ? paymentMethodMap.get(tx.paymentMethodId) : undefined

  const subtitle =
    tx.type === 'transfer'
      ? [acc?.name ?? 'Account', toAcc?.name ?? 'Account'].join(' → ')
      : [cat?.name ?? 'Uncategorized', method?.name ?? acc?.name].filter(Boolean).join(' · ')

  return (
    <Link
      to="/transactions/$transactionId"
      params={{ transactionId: tx.id }}
      className="flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-accent/60 active:bg-accent"
    >
      {tx.type === 'transfer' ? (
        <IconBadge icon={ArrowLeftRight} color="blue" />
      ) : (
        <IconBadge icon={getIcon(cat?.icon)} color={cat?.color ?? 'slate'} />
      )}
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate text-[15px] font-medium">
          <span className="truncate">{tx.title || cat?.name || 'Transaction'}</span>
          {(tx.recurringId || tx.loanId) && <Repeat className="size-3.5 shrink-0 text-muted-foreground" aria-label="Scheduled" />}
        </p>
        <p className="truncate text-[13px] text-muted-foreground">{subtitle}</p>
      </div>
      <div className="flex flex-col items-end gap-0.5">
        <TransactionAmount tx={tx} className="text-[15px]" />
        <span className="text-[12px] text-muted-foreground tabular-nums">
          {showDate ? formatRelativeDay(tx.date) : formatTime(tx.date)}
        </span>
      </div>
    </Link>
  )
}

/** Transactions grouped under day headers with each day's net. */
export function GroupedTransactionList({ transactions }: { transactions: readonly Transaction[] }) {
  const { money } = useRefData()
  const groups = [...groupBy(transactions, (t) => t.date.slice(0, 10)).entries()]
  return (
    <div className="space-y-4">
      {groups.map(([day, txs]) => {
        let net = 0
        for (const t of txs) net += t.type === 'income' ? t.amount : t.type === 'expense' ? -t.amount : 0
        net = round2(net)
        return (
          <section key={day}>
            <div className="sticky top-0 z-10 -mx-1 flex items-center justify-between bg-background/90 px-3 py-1.5 backdrop-blur-sm">
              <h3 className="text-[13px] font-semibold text-muted-foreground">{formatRelativeDay(day)}</h3>
              <span className={cn('text-[12.5px] font-medium tabular-nums', net > 0 ? 'text-income' : 'text-muted-foreground')}>
                {net === 0 ? '' : money.signed(net)}
              </span>
            </div>
            <div className="mt-1 rounded-2xl border bg-card p-1.5 shadow-soft">
              {txs.map((t) => (
                <TransactionRow key={t.id} tx={t} />
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}

export const TransactionListSkeleton = React.memo(function TransactionListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2 p-2">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 py-1.5">
          <div className="size-11 animate-pulse rounded-[14px] bg-muted" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-2/5 animate-pulse rounded bg-muted" />
            <div className="h-3 w-1/4 animate-pulse rounded bg-muted" />
          </div>
          <div className="h-4 w-16 animate-pulse rounded bg-muted" />
        </div>
      ))}
    </div>
  )
})
