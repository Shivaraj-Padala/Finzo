import * as React from 'react'
import { BellRing, CircleCheck, CirclePause, CirclePlay, CircleX, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { DetailRow } from '@/components/shared/page'
import { IconBadge } from '@/components/shared/icon-badge'
import { getIcon } from '@/components/shared/icons'
import { ConfirmDialog } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Badge } from '@/components/ui/misc'
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import type { Occurrence, Recurring } from '@/db/schema'
import { useRefData } from '@/features/data/ref-data'
import type { Commitment } from '@/features/plans/commitments'
import { usePaymentActions } from '@/features/plans/payment-sheet'
import { revertWithUndo } from '@/features/plans/revert'
import { formatDate, formatDueIn, todayISO } from '@/lib/dates'
import { runAction } from '@/lib/report-error'
import { cn } from '@/lib/utils'
import { cancelRecurring, deleteRecurring, pauseRecurring, resumeRecurring } from './api'
import { describeFrequency, monthlyEquivalent, reminderLabel, type Lifecycle, type RecurringScheduleState } from './schedule'

export function LifecycleBadge({ lifecycle }: { lifecycle: Lifecycle }) {
  if (lifecycle === 'paused') return <Badge variant="warning">Paused</Badge>
  if (lifecycle === 'cancelled') return <Badge variant="muted">Cancelled</Badge>
  if (lifecycle === 'expired') return <Badge variant="muted">Expired</Badge>
  return null
}

export function RecurringRow({
  item,
  state,
  onOpen,
}: {
  item: Recurring
  state: RecurringScheduleState
  onOpen: () => void
}) {
  const { money, categoryMap } = useRefData()
  const cat = item.categoryId ? categoryMap.get(item.categoryId) : undefined
  const pendingCount = state.pending.length
  const monthly = monthlyEquivalent(item)
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-accent/60 active:bg-accent"
    >
      <IconBadge icon={getIcon(cat?.icon)} color={cat?.color ?? 'slate'} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-medium">{item.name}</p>
        <div className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
          <LifecycleBadge lifecycle={state.lifecycle} />
          {pendingCount > 0 ? (
            <Badge variant={state.pending.some((p) => p.state !== 'due_today') ? 'expense' : 'warning'}>
              {pendingCount === 1 ? formatDueIn(state.pending[0].dueDate) : `${pendingCount} pending`}
            </Badge>
          ) : state.lifecycle === 'active' && state.nextDue ? (
            <span className="truncate">Next {formatDate(state.nextDue, { day: 'numeric', month: 'short' })}</span>
          ) : null}
          <span className="truncate">· {describeFrequency(item)}</span>
        </div>
      </div>
      <div className="text-right">
        <p className={cn('text-[15px] font-semibold tabular-nums', item.kind === 'income' && 'text-income')}>
          {item.isVariable && '~'}
          {money.format(item.amount)}
        </p>
        {item.frequency !== 'monthly' && (
          <p className="text-[11.5px] text-muted-foreground tabular-nums">{money.format(monthly)}/mo</p>
        )}
      </div>
    </button>
  )
}

/** Detail + actions for one recurring item. */
export function RecurringDetailSheet({
  item,
  state,
  occurrences,
  commitments,
  open,
  onOpenChange,
  onEdit,
}: {
  item: Recurring | null
  state: RecurringScheduleState | undefined
  occurrences: readonly Occurrence[]
  commitments: readonly Commitment[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onEdit: (item: Recurring) => void
}) {
  const { money, categoryMap, accountMap, paymentMethodMap } = useRefData()
  const { settle } = usePaymentActions()
  const [confirm, setConfirm] = React.useState<'cancel' | 'delete' | null>(null)
  if (!item || !state) return null

  const cat = item.categoryId ? categoryMap.get(item.categoryId) : undefined
  const isIncome = item.kind === 'income'
  const history = [...occurrences].filter((o) => o.kind === 'scheduled').sort((a, b) => b.dueDate.localeCompare(a.dueDate)).slice(0, 12)
  const nextCommitment = commitments.find((c) => c.source === 'recurring' && c.sourceId === item.id)
  const life = state.lifecycle
  const reminder = reminderLabel(item.reminderDays)

  const close = () => onOpenChange(false)

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent>
          <SheetHeader>
            <div className="flex items-center gap-3">
              <IconBadge icon={getIcon(cat?.icon)} color={cat?.color ?? 'slate'} />
              <div className="min-w-0">
                <SheetTitle className="truncate">{item.name}</SheetTitle>
                <SheetDescription>
                  {describeFrequency(item)} · {cat?.name ?? 'Uncategorized'}
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>
          <SheetBody className="grid gap-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-surface/70 p-3.5">
                <p className="text-[12px] text-muted-foreground">{item.isVariable ? 'Estimated amount' : 'Amount'}</p>
                <p className={cn('text-xl font-semibold', isIncome && 'text-income')}>{money.format(item.amount)}</p>
                <p className="text-[12px] text-muted-foreground">{money.format(monthlyEquivalent(item))} per month</p>
              </div>
              <div className="rounded-2xl bg-surface/70 p-3.5">
                <p className="text-[12px] text-muted-foreground">{isIncome ? 'Next expected' : 'Next due'}</p>
                <p className="text-xl font-semibold">{state.nextDue ? formatDate(state.nextDue, { day: 'numeric', month: 'short' }) : '—'}</p>
                <p className="text-[12px] text-muted-foreground">
                  {life !== 'active' ? <LifecycleBadge lifecycle={life} /> : state.nextDue ? formatDueIn(state.nextDue) : 'No upcoming dates'}
                </p>
              </div>
            </div>

            {state.pending.length > 0 && (
              <div className="rounded-2xl border border-expense/25 bg-expense-soft/60 p-3.5">
                <p className="text-sm font-medium text-expense">
                  {state.pending.length === 1 ? '1 payment' : `${state.pending.length} payments`} awaiting confirmation
                </p>
                <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                  {state.pending.map((p) => formatDate(p.dueDate, { day: 'numeric', month: 'short' })).join(', ')}
                </p>
              </div>
            )}

            {nextCommitment && (
              <Button
                variant={isIncome ? 'income' : 'default'}
                onClick={() => {
                  close()
                  settle(nextCommitment)
                }}
              >
                <CircleCheck />
                {isIncome ? 'Mark' : 'Pay'} {formatDate(nextCommitment.dueDate, { day: 'numeric', month: 'short' })}{' '}
                {isIncome ? 'as received' : 'now'}
              </Button>
            )}

            <div className="divide-y rounded-2xl border px-3.5">
              <DetailRow label={isIncome ? 'Received in' : 'Paid from'}>{item.accountId ? (accountMap.get(item.accountId)?.name ?? '—') : '—'}</DetailRow>
              <DetailRow label="Method">{item.paymentMethodId ? (paymentMethodMap.get(item.paymentMethodId)?.name ?? '—') : '—'}</DetailRow>
              <DetailRow label="Started">{formatDate(item.startDate)}</DetailRow>
              <DetailRow label={life === 'expired' ? 'Ended' : 'Ends'}>
                {item.cancelledOn ? `Cancelled ${formatDate(item.cancelledOn)}` : item.endDate ? formatDate(item.endDate) : item.autoRenew ? 'Auto-renews' : 'No end date'}
              </DetailRow>
              <DetailRow label="Reminder">
                <span className="inline-flex items-center gap-1.5">
                  <BellRing className="size-3.5 text-muted-foreground" />
                  {reminder}
                </span>
              </DetailRow>
              {item.notes && <DetailRow label="Notes">{item.notes}</DetailRow>}
            </div>

            <div>
              <p className="mb-2 text-[13px] font-semibold text-muted-foreground">History</p>
              {history.length ? (
                <ul className="divide-y rounded-2xl border px-3.5">
                  {history.map((o) => (
                    <li key={o.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <span>
                        {formatDate(o.dueDate, { day: 'numeric', month: 'short', year: 'numeric' })}
                        {o.paidDate && o.paidDate !== o.dueDate && (
                          <span className="block text-[12px] text-muted-foreground">
                            {isIncome ? 'Received' : 'Paid'} {formatDate(o.paidDate, { day: 'numeric', month: 'short' })}
                          </span>
                        )}
                      </span>
                      <span className="flex items-center gap-2">
                        {o.status === 'paid' ? (
                          <span className="font-semibold tabular-nums">{money.format(o.amount)}</span>
                        ) : (
                          <Badge variant={o.status === 'missed' ? 'expense' : 'muted'} className="capitalize">
                            {o.status}
                          </Badge>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="-mr-2 text-muted-foreground"
                          onClick={() =>
                            revertWithUndo(o.id, o.status === 'paid' ? 'Marked as unpaid — its transaction was removed' : 'Reverted')
                          }
                        >
                          {o.status === 'paid' ? 'Mark unpaid' : 'Undo'}
                        </Button>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-2xl border border-dashed px-4 py-5 text-center text-sm text-muted-foreground">
                  No confirmed {isIncome ? 'receipts' : 'payments'} yet
                </p>
              )}
            </div>
          </SheetBody>
          <SheetFooter>
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => {
                close()
                onEdit(item)
              }}
            >
              <Pencil /> Edit
            </Button>
            {life === 'active' && (
              <Button
                variant="outline"
                className="flex-1"
                onClick={() =>
                  runAction(async () => {
                    await pauseRecurring(item)
                    toast(`${item.name} paused`)
                  })
                }
              >
                <CirclePause /> Pause
              </Button>
            )}
            {(life === 'paused' || life === 'cancelled') && (
              <Button
                variant="outline"
                className="flex-1"
                onClick={() =>
                  runAction(async () => {
                    await resumeRecurring(item)
                    toast.success(`${item.name} is active again from ${formatDate(todayISO(), { day: 'numeric', month: 'short' })}`)
                  })
                }
              >
                <CirclePlay /> {life === 'paused' ? 'Resume' : 'Reactivate'}
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" className="shrink-0" aria-label={`More actions for ${item.name}`}>
                  <MoreHorizontal className="size-[18px]" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top">
                {life !== 'cancelled' && life !== 'expired' && (
                  <DropdownMenuItem onSelect={() => setConfirm('cancel')}>
                    <CircleX /> Cancel schedule
                  </DropdownMenuItem>
                )}
                {life !== 'cancelled' && life !== 'expired' && <DropdownMenuSeparator />}
                <DropdownMenuItem destructive onSelect={() => setConfirm('delete')}>
                  <Trash2 /> Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SheetFooter>
        </SheetContent>
      </Sheet>
      <ConfirmDialog
        open={confirm === 'cancel'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Cancel ${item.name}?`}
        description="No new dues will be created from today. Your history is kept and you can reactivate it later."
        confirmLabel="Cancel schedule"
        destructive
        onConfirm={async () => {
          await cancelRecurring(item)
          toast(`${item.name} cancelled`)
        }}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Delete ${item.name}?`}
        description="The schedule is removed. Transactions already recorded stay in your history."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          close()
          await deleteRecurring(item.id)
          toast(`${item.name} deleted`)
        }}
      />
    </>
  )
}
