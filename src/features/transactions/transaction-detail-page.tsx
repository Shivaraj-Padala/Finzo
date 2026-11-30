import * as React from 'react'
import { Link, getRouteApi, useNavigate } from '@tanstack/react-router'
import { ArrowLeftRight, Copy, FileQuestion, Pencil, Repeat, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { DetailRow, EmptyState, Page, PageHeader } from '@/components/shared/page'
import { IconBadge } from '@/components/shared/icon-badge'
import { ACCOUNT_TYPE_LABELS, getIcon } from '@/components/shared/icons'
import { ConfirmDialog } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge, Skeleton } from '@/components/ui/misc'
import { db } from '@/db/db'
import { useTransaction } from '@/features/data/queries'
import { useRefData } from '@/features/data/ref-data'
import { formatDate, formatTime } from '@/lib/dates'
import { runAction } from '@/lib/report-error'
import { cn } from '@/lib/utils'
import { useLiveQuery } from 'dexie-react-hooks'
import { deleteTransaction, restoreTransaction } from './api'
import { useTransactionSheet } from './transaction-sheet'

const route = getRouteApi('/transactions/$transactionId')

export function TransactionDetailPage() {
  const { transactionId } = route.useParams()
  const tx = useTransaction(transactionId)
  const navigate = useNavigate()
  const { categoryMap, accountMap, paymentMethodMap, money } = useRefData()
  const { openTransaction } = useTransactionSheet()
  const [confirmDelete, setConfirmDelete] = React.useState(false)

  const linkedName = useLiveQuery(async () => {
    if (!tx) return null
    if (tx.recurringId) return (await db.recurring.get(tx.recurringId))?.name ?? null
    if (tx.loanId) return (await db.loans.get(tx.loanId))?.name ?? null
    return null
  }, [tx?.recurringId, tx?.loanId])

  if (tx === undefined) {
    return (
      <Page>
        <PageHeader title="Transaction" back="/transactions" />
        <Skeleton className="h-64 rounded-2xl" />
      </Page>
    )
  }

  if (tx === null) {
    return (
      <Page>
        <PageHeader title="Transaction" back="/transactions" />
        <Card>
          <EmptyState
            icon={FileQuestion}
            title="Transaction not found"
            description="It may have been deleted."
            action={
              <Button asChild>
                <Link to="/transactions">All transactions</Link>
              </Button>
            }
          />
        </Card>
      </Page>
    )
  }

  const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined
  const acc = tx.accountId ? accountMap.get(tx.accountId) : undefined
  const toAcc = tx.toAccountId ? accountMap.get(tx.toAccountId) : undefined
  const method = tx.paymentMethodId ? paymentMethodMap.get(tx.paymentMethodId) : undefined
  const isTransfer = tx.type === 'transfer'
  const linked = tx.occurrenceId && (tx.recurringId || tx.loanId)

  const onDelete = async () => {
    const removed = await deleteTransaction(tx.id)
    void navigate({ to: '/transactions', replace: true })
    if (removed) {
      toast('Transaction deleted', { action: { label: 'Undo', onClick: () => runAction(() => restoreTransaction(removed)) } })
    }
  }

  return (
    <Page className="max-w-2xl">
      <PageHeader
        title="Details"
        back="/transactions"
        actions={
          <Button variant="outline" size="sm" onClick={() => openTransaction({ mode: 'edit', transaction: tx })}>
            <Pencil /> Edit
          </Button>
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col items-center gap-3 border-b bg-surface/40 px-5 py-8 text-center">
          {isTransfer ? (
            <IconBadge icon={ArrowLeftRight} color="blue" size="lg" />
          ) : (
            <IconBadge icon={getIcon(cat?.icon)} color={cat?.color ?? 'slate'} size="lg" />
          )}
          <div>
            <p className="text-[15px] font-medium text-muted-foreground">{tx.title}</p>
            <p
              className={cn(
                'mt-1 text-4xl font-semibold tracking-tight',
                tx.type === 'income' ? 'text-income' : tx.type === 'expense' ? 'text-foreground' : 'text-info',
              )}
            >
              {tx.type === 'income' ? '+' : tx.type === 'expense' ? '−' : ''}
              {money.format(tx.amount)}
            </p>
          </div>
          <Badge variant={tx.type === 'income' ? 'income' : tx.type === 'expense' ? 'expense' : 'info'} className="capitalize">
            {tx.type}
          </Badge>
        </div>
        <CardContent className="divide-y pt-2">
          <DetailRow label="Date">
            {formatDate(tx.date, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })}
            <span className="block text-[12.5px] font-normal text-muted-foreground">{formatTime(tx.date)}</span>
          </DetailRow>
          {!isTransfer && <DetailRow label="Category">{cat?.name ?? 'Uncategorized'}</DetailRow>}
          {isTransfer ? (
            <>
              <DetailRow label="From">{acc?.name ?? '—'}</DetailRow>
              <DetailRow label="To">{toAcc?.name ?? '—'}</DetailRow>
            </>
          ) : (
            <DetailRow label="Account">
              {acc ? (
                <Link to="/more/accounts/$accountId" params={{ accountId: acc.id }} className="text-primary hover:underline">
                  {acc.name}
                  {acc.lastFour && ` ••${acc.lastFour}`}
                </Link>
              ) : (
                '—'
              )}
              {acc && <span className="block text-[12.5px] font-normal text-muted-foreground">{ACCOUNT_TYPE_LABELS[acc.type]}</span>}
            </DetailRow>
          )}
          <DetailRow label="Payment method">{method?.name ?? '—'}</DetailRow>
          {linked && linkedName && (
            <DetailRow label="Scheduled payment">
              <span className="inline-flex items-center gap-1.5">
                <Repeat className="size-3.5 text-muted-foreground" />
                {linkedName}
              </span>
            </DetailRow>
          )}
          {tx.tags.length > 0 && (
            <DetailRow label="Tags">
              <span className="flex flex-wrap justify-end gap-1">
                {tx.tags.map((t) => (
                  <Link key={t} to="/transactions" search={{ tag: t, period: 'all' }}>
                    <Badge variant="secondary">#{t}</Badge>
                  </Link>
                ))}
              </span>
            </DetailRow>
          )}
          {tx.notes && (
            <div className="py-3">
              <p className="text-sm text-muted-foreground">Notes</p>
              <p className="mt-1 text-sm whitespace-pre-wrap">{tx.notes}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Button variant="outline" onClick={() => openTransaction({ mode: 'duplicate', transaction: tx })}>
          <Copy /> Duplicate
        </Button>
        <Button variant="destructive-soft" onClick={() => setConfirmDelete(true)}>
          <Trash2 /> Delete
        </Button>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this transaction?"
        description={
          linked
            ? `It settles a scheduled payment for ${linkedName ?? 'a plan'} — that payment will show as unpaid again.`
            : 'This removes it from your history and totals.'
        }
        confirmLabel="Delete"
        destructive
        onConfirm={onDelete}
      />
    </Page>
  )
}
