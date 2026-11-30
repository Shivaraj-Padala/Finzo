import * as React from 'react'
import { Link, getRouteApi, useNavigate } from '@tanstack/react-router'
import { CircleCheck, FileQuestion, HandCoins, Lock, LockOpen, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { submitHandler, useAppForm } from '@/components/form/form'
import { amountString, dateString, emptyToNull } from '@/components/form/validators'
import { DetailRow, EmptyState, Page, PageHeader, SectionTitle } from '@/components/shared/page'
import { IconBadge } from '@/components/shared/icon-badge'
import { ACCOUNT_TYPE_ICONS, LOAN_TYPE_ICONS, LOAN_TYPE_LABELS } from '@/components/shared/icons'
import { accountOptions } from '@/components/shared/picker-options'
import { ConfirmDialog } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Badge, Progress, Skeleton } from '@/components/ui/misc'
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import type { Loan } from '@/db/schema'
import { useRefData } from '@/features/data/ref-data'
import { recordPrepayment } from '@/features/plans/api'
import { revertWithUndo } from '@/features/plans/revert'
import { CommitmentRow } from '@/features/plans/commitment-row'
import { usePaymentActions } from '@/features/plans/payment-sheet'
import { usePlans } from '@/features/plans/use-plans'
import { formatDate, ordinal, todayISO } from '@/lib/dates'
import { runAction } from '@/lib/report-error'
import { parseAmount, round2 } from '@/lib/utils'
import { closeLoan, deleteLoan, reopenLoan } from './api'
import { useLoanEditor } from './loan-form'
import { installmentDueDate } from './loan-math'
import { LoanStatusBadge } from './loans-page'

const route = getRouteApi('/plans/loans/$loanId')

export function LoanDetailPage() {
  const { loanId } = route.useParams()
  const plans = usePlans(400)
  const navigate = useNavigate()
  const { money, accountMap, paymentMethodMap } = useRefData()
  const { settle } = usePaymentActions()
  const editor = useLoanEditor()
  const [confirm, setConfirm] = React.useState<'close' | 'delete' | null>(null)
  const [prepayOpen, setPrepayOpen] = React.useState(false)

  if (!plans) {
    return (
      <Page>
        <PageHeader title="Loan" back="/plans/loans" />
        <Skeleton className="h-72 rounded-2xl" />
      </Page>
    )
  }

  const loan = plans.loans.find((l) => l.id === loanId)
  if (!loan) {
    return (
      <Page>
        <PageHeader title="Loan" back="/plans/loans" />
        <Card>
          <EmptyState
            icon={FileQuestion}
            title="Loan not found"
            action={
              <Button asChild>
                <Link to="/plans/loans">All loans</Link>
              </Button>
            }
          />
        </Card>
      </Page>
    )
  }

  const state = plans.loanStates.get(loan.id)!
  const commitments = plans.commitments.filter((c) => c.source === 'loan' && c.sourceId === loan.id)
  const due = commitments.filter((c) => c.state !== 'upcoming')
  const next = commitments.find((c) => c.state === 'upcoming')
  const history = [...(plans.occurrencesBySource.get(loan.id) ?? [])].sort(
    (a, b) => (b.paidDate ?? b.dueDate).localeCompare(a.paidDate ?? a.dueDate) || b.installmentNo - a.installmentNo,
  )
  const upcoming = commitments.filter((c) => c.state === 'upcoming').slice(0, 6)
  const totalInterest = round2(loan.emiAmount * loan.tenureMonths - loan.principal)
  const acc = loan.accountId ? accountMap.get(loan.accountId) : undefined

  return (
    <Page className="max-w-4xl">
      <PageHeader
        title={loan.name}
        subtitle={[loan.lender, LOAN_TYPE_LABELS[loan.type]].filter(Boolean).join(' · ')}
        back="/plans/loans"
        actions={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" aria-label="Loan actions">
                <MoreHorizontal className="size-[18px]" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={() => editor.open(loan)}>
                <Pencil /> Edit loan
              </DropdownMenuItem>
              {!state.isCompleted && (
                <DropdownMenuItem onSelect={() => setPrepayOpen(true)}>
                  <HandCoins /> Record prepayment
                </DropdownMenuItem>
              )}
              {loan.status === 'active' ? (
                <DropdownMenuItem onSelect={() => setConfirm('close')}>
                  <Lock /> Close loan
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  onSelect={() =>
                    runAction(async () => {
                      await reopenLoan(loan.id)
                      toast('Loan reopened')
                    })
                  }
                >
                  <LockOpen /> Reopen loan
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem destructive onSelect={() => setConfirm('delete')}>
                <Trash2 /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr] lg:items-start">
        <div className="grid gap-5">
          <Card className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[12.5px] text-muted-foreground">{state.isCompleted ? 'Loan completed' : 'Outstanding principal'}</p>
                <p className="text-4xl font-semibold tracking-tight">{money.format(state.outstanding)}</p>
              </div>
              <IconBadge icon={LOAN_TYPE_ICONS[loan.type]} color="indigo" size="lg" />
            </div>
            <Progress value={state.principalRepaidPct} tone="income" className="mt-5 h-3" />
            <div className="mt-2 flex justify-between text-[12.5px] text-muted-foreground">
              <span>
                {money.format(state.principalRepaid)} repaid ({Math.round(state.principalRepaidPct)}%)
              </span>
              <span>of {money.format(loan.principal)}</span>
            </div>
            <div className="mt-5 grid grid-cols-3 gap-3 border-t pt-4 text-center">
              <Stat label="EMIs paid" value={`${state.paidCount}`} />
              <Stat label="Remaining" value={`${state.remainingCount}`} />
              <Stat label="Monthly EMI" value={money.compact(loan.emiAmount)} />
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <LoanStatusBadge state={state} />
              {state.estimatedClosureDate && !state.isCompleted && (
                <Badge variant="info">Estimated closure {formatDate(state.estimatedClosureDate, { month: 'short', year: 'numeric' })}</Badge>
              )}
            </div>
          </Card>

          {due.length > 0 && (
            <section>
              <SectionTitle title="Needs attention" />
              <Card className="p-1.5">
                {due.map((c) => (
                  <CommitmentRow key={c.key} c={c} />
                ))}
              </Card>
            </section>
          )}

          {next && (
            <Card className="p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[12.5px] text-muted-foreground">
                    Next EMI · #{next.installmentNo} of {loan.tenureMonths}
                  </p>
                  <p className="text-2xl font-semibold">{money.format(next.amount)}</p>
                  <p className="text-[12.5px] text-muted-foreground">
                    Due {formatDate(next.dueDate, { weekday: 'short', day: 'numeric', month: 'short' })}
                  </p>
                </div>
                <Button onClick={() => settle(next)}>
                  <CircleCheck /> Mark paid
                </Button>
              </div>
              <div className="mt-4 grid gap-1.5">
                <div className="flex h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full bg-[var(--chart-accent)]" style={{ width: `${(state.nextPrincipal / loan.emiAmount) * 100}%` }} />
                  <div className="h-full w-0.5 bg-card" />
                  <div className="h-full flex-1 bg-[var(--chart-muted)]" />
                </div>
                <div className="flex justify-between text-[12px] text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <span className="size-2 rounded-[3px] bg-[var(--chart-accent)]" /> Principal {money.format(state.nextPrincipal)}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="size-2 rounded-[3px] bg-[var(--chart-muted)]" /> Interest {money.format(state.nextInterest)}
                  </span>
                </div>
              </div>
            </Card>
          )}

          <section>
            <SectionTitle title="Payment history" />
            <Card className="p-1.5">
              {history.length ? (
                <ul className="divide-y">
                  {history.map((o) => (
                    <li key={o.id} className="flex items-center justify-between gap-3 px-2.5 py-3 text-sm">
                      <div>
                        <p className="font-medium">
                          {o.kind === 'prepayment' ? 'Prepayment' : `EMI #${o.installmentNo}`}
                          {o.status === 'missed' && (
                            <Badge variant="expense" className="ml-2">
                              Missed
                            </Badge>
                          )}
                        </p>
                        <p className="text-[12.5px] text-muted-foreground">
                          {o.status === 'paid' && o.paidDate ? `Paid ${formatDate(o.paidDate)}` : `Due ${formatDate(o.dueDate)}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        {o.status === 'paid' && <span className="font-semibold tabular-nums">{money.format(o.amount)}</span>}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="-mr-2 text-muted-foreground"
                          onClick={() =>
                            revertWithUndo(
                              o.id,
                              o.kind === 'prepayment'
                                ? 'Prepayment removed'
                                : o.status === 'paid'
                                  ? 'Payment removed — the EMI shows as unpaid again'
                                  : 'Reverted',
                            )
                          }
                        >
                          {o.status !== 'paid' ? 'Undo' : o.kind === 'prepayment' ? 'Remove' : 'Mark unpaid'}
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                  {loan.paidBeforeTracking > 0
                    ? `${loan.paidBeforeTracking} EMIs were paid before you started tracking. New payments appear here.`
                    : 'No EMIs confirmed yet.'}
                </p>
              )}
            </Card>
          </section>
        </div>

        <div className="grid gap-5">
          <Card>
            <CardContent className="divide-y pt-2">
              <DetailRow label="Principal">{money.format(loan.principal)}</DetailRow>
              <DetailRow label="Interest rate">{loan.interestRate}% p.a.</DetailRow>
              <DetailRow label="EMI">{money.format(loan.emiAmount)}</DetailRow>
              <DetailRow label="Tenure">
                {loan.tenureMonths} months ({(loan.tenureMonths / 12).toFixed(loan.tenureMonths % 12 ? 1 : 0)} yrs)
              </DetailRow>
              <DetailRow label="Started">{formatDate(loan.startDate)}</DetailRow>
              <DetailRow label="EMI due">{ordinal(Number(loan.firstEmiDate.slice(8, 10)))} of each month</DetailRow>
              <DetailRow label="Ends">{formatDate(state.endDate)}</DetailRow>
              <DetailRow label="Total interest (scheduled)">{money.format(Math.max(0, totalInterest))}</DetailRow>
              {state.interestPaid > 0 && <DetailRow label="Interest paid (tracked)">{money.format(state.interestPaid)}</DetailRow>}
              <DetailRow label="Paid from">
                {acc ? (
                  <span className="inline-flex items-center gap-1.5">
                    {(() => {
                      const Icon = ACCOUNT_TYPE_ICONS[acc.type]
                      return <Icon className="size-3.5 text-muted-foreground" />
                    })()}
                    {acc.name}
                  </span>
                ) : (
                  '—'
                )}
              </DetailRow>
              {loan.paymentMethodId && <DetailRow label="Method">{paymentMethodMap.get(loan.paymentMethodId)?.name ?? '—'}</DetailRow>}
              {loan.closedOn && <DetailRow label="Closed on">{formatDate(loan.closedOn)}</DetailRow>}
              {loan.notes && <DetailRow label="Notes">{loan.notes}</DetailRow>}
            </CardContent>
          </Card>

          {upcoming.length > 0 && (
            <section>
              <SectionTitle title="Upcoming schedule" />
              <Card className="p-1.5">
                <ul className="divide-y">
                  {upcoming.map((c) => (
                    <li key={c.key} className="flex items-center justify-between px-2.5 py-2.5 text-sm">
                      <span>
                        EMI #{c.installmentNo}
                        <span className="block text-[12.5px] text-muted-foreground">{formatDate(c.dueDate)}</span>
                      </span>
                      <span className="font-semibold tabular-nums">{money.format(c.amount)}</span>
                    </li>
                  ))}
                  {state.remainingCount > upcoming.length && state.next && (
                    <li className="px-2.5 py-2.5 text-[12.5px] text-muted-foreground">
                      …and {state.remainingCount - upcoming.length - due.length} more until{' '}
                      {formatDate(installmentDueDate(loan, loan.tenureMonths), { month: 'short', year: 'numeric' })}
                    </li>
                  )}
                </ul>
              </Card>
            </section>
          )}
        </div>
      </div>

      <PrepaymentSheet loan={loan} open={prepayOpen} onOpenChange={setPrepayOpen} outstanding={state.outstanding} />
      {editor.element}
      <ConfirmDialog
        open={confirm === 'close'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Close this loan?"
        description="Use this if the loan was foreclosed or settled. It moves to completed loans; history is preserved and you can reopen it."
        confirmLabel="Close loan"
        onConfirm={async () => {
          await closeLoan(loan.id)
          toast.success(`${loan.name} closed`)
        }}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Delete ${loan.name}?`}
        description="The loan and its schedule are removed. EMI transactions already recorded stay in your history."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          await deleteLoan(loan.id)
          void navigate({ to: '/plans/loans', replace: true })
          toast(`${loan.name} deleted`)
        }}
      />
    </Page>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-lg font-semibold">{value}</p>
      <p className="text-[12px] text-muted-foreground">{label}</p>
    </div>
  )
}

const prepaySchema = (outstanding: number, limitLabel: string) =>
  z
    .object({
      amount: amountString(),
      date: dateString,
      accountId: z.string(),
      notes: z.string().max(500),
    })
    .refine((v) => !(parseAmount(v.amount) > outstanding + 0.005), { path: ['amount'], message: `Can't be more than the outstanding ${limitLabel}` })

function PrepaymentSheet({
  loan,
  open,
  onOpenChange,
  outstanding,
}: {
  loan: Loan
  open: boolean
  onOpenChange: (o: boolean) => void
  outstanding: number
}) {
  const { accounts, money } = useRefData()
  const form = useAppForm({
    defaultValues: { amount: '', date: todayISO(), accountId: loan.accountId ?? '', notes: '' },
    validators: { onChange: prepaySchema(outstanding, money.format(outstanding)) },
    onSubmit: async ({ value, formApi }) => {
      await recordPrepayment(loan, {
        amount: parseAmount(value.amount),
        date: value.date,
        accountId: emptyToNull(value.accountId),
        paymentMethodId: loan.paymentMethodId,
        notes: value.notes.trim(),
      })
      toast.success('Prepayment recorded — closure date updated')
      formApi.reset()
      onOpenChange(false)
    },
  })
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <form onSubmit={submitHandler(form)} className="flex min-h-0 flex-1 flex-col" noValidate>
          <SheetHeader>
            <SheetTitle>Record prepayment</SheetTitle>
            <SheetDescription>Reduces the outstanding principal ({money.format(outstanding)}) and brings the closure date forward.</SheetDescription>
          </SheetHeader>
          <SheetBody className="grid gap-4">
            <div className="grid grid-cols-2 gap-3">
              <form.AppField name="amount">{(field) => <field.AmountField label="Amount" autoFocus />}</form.AppField>
              <form.AppField name="date">{(field) => <field.DateField label="Paid on" max={todayISO()} />}</form.AppField>
            </div>
            <form.AppField name="accountId">
              {(field) => (
                <field.SelectField label="Paid from" noneLabel="Not set" options={accountOptions(accounts, [loan.accountId])} />
              )}
            </form.AppField>
            <form.AppField name="notes">{(field) => <field.TextField label="Note" placeholder="Optional" />}</form.AppField>
          </SheetBody>
          <SheetFooter>
            <form.AppForm>
              <form.SubmitButton size="lg">Record prepayment</form.SubmitButton>
            </form.AppForm>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  )
}
