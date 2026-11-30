import { Link } from '@tanstack/react-router'
import { ChevronRight, Landmark, Plus } from 'lucide-react'
import { EmptyState, Page, PageHeader, SectionTitle } from '@/components/shared/page'
import { IconBadge } from '@/components/shared/icon-badge'
import { LOAN_TYPE_ICONS, LOAN_TYPE_LABELS } from '@/components/shared/icons'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge, Progress, Skeleton } from '@/components/ui/misc'
import type { Loan } from '@/db/schema'
import { useRefData } from '@/features/data/ref-data'
import { CommitmentRow } from '@/features/plans/commitment-row'
import { isAttention } from '@/features/plans/commitments'
import { usePlans } from '@/features/plans/use-plans'
import { formatDate, formatDueIn } from '@/lib/dates'
import { sumBy } from '@/lib/utils'
import type { LoanState } from './loan-math'
import { useLoanEditor } from './loan-form'

export function LoansPage() {
  const plans = usePlans(30)
  const { money } = useRefData()
  const editor = useLoanEditor()

  const header = (
    <PageHeader
      title="Loans & EMIs"
      subtitle="Plans"
      back="/plans"
      actions={
        <Button size="sm" onClick={() => editor.open()}>
          <Plus /> Add loan
        </Button>
      }
    />
  )

  if (!plans) {
    return (
      <Page>
        {header}
        <Skeleton className="h-64 rounded-2xl" />
      </Page>
    )
  }

  const stateOf = (l: Loan) => plans.loanStates.get(l.id)!
  const active = plans.loans.filter((l) => !stateOf(l).isCompleted)
  const completed = plans.loans.filter((l) => stateOf(l).isCompleted)
  const attention = plans.commitments.filter((c) => c.source === 'loan' && isAttention(c))
  const nextEmi = plans.commitments.find((c) => c.source === 'loan' && c.state === 'upcoming')
  const totalPrincipal = sumBy(active, (l) => l.principal)
  const totalOutstanding = plans.totals.loanOutstanding

  return (
    <Page>
      {header}
      {plans.loans.length === 0 ? (
        <Card>
          <EmptyState
            icon={Landmark}
            title="No loans tracked"
            description="Add home, car, personal, education loans or credit card EMIs to track repayments and closure dates."
            action={
              <Button onClick={() => editor.open()}>
                <Plus /> Add a loan
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-5">
          <Card className="grid gap-5 p-5 sm:grid-cols-[1.3fr_1fr_1fr_1fr] sm:items-end">
            <div>
              <p className="text-[12.5px] text-muted-foreground">Total outstanding</p>
              <p className="text-3xl font-semibold tracking-tight">{money.format(totalOutstanding)}</p>
              {totalPrincipal > 0 && (
                <>
                  <Progress value={((totalPrincipal - totalOutstanding) / totalPrincipal) * 100} tone="income" className="mt-3 h-2" />
                  <p className="mt-1.5 text-[12px] text-muted-foreground">
                    {Math.round(((totalPrincipal - totalOutstanding) / totalPrincipal) * 100)}% of {money.compact(totalPrincipal)} repaid
                  </p>
                </>
              )}
            </div>
            <Mini label="Monthly EMIs" value={money.format(plans.totals.emiMonthly)} />
            <Mini label="Active loans" value={String(active.length)} />
            <Mini
              label="Next EMI"
              value={nextEmi ? money.format(nextEmi.amount) : '—'}
              hint={nextEmi ? `${nextEmi.name} · ${formatDate(nextEmi.dueDate, { day: 'numeric', month: 'short' })}` : undefined}
            />
          </Card>

          {attention.length > 0 && (
            <section>
              <SectionTitle title="Needs attention" />
              <Card className="p-1.5">
                {attention.map((c) => (
                  <CommitmentRow key={c.key} c={c} />
                ))}
              </Card>
            </section>
          )}

          {active.length > 0 && (
            <section>
              <SectionTitle title="Active loans" />
              <div className="grid gap-3 md:grid-cols-2">
                {active.map((l) => (
                  <LoanCard key={l.id} loan={l} state={stateOf(l)} />
                ))}
              </div>
            </section>
          )}

          {completed.length > 0 && (
            <section>
              <SectionTitle title="Completed loans" />
              <div className="grid gap-3 md:grid-cols-2">
                {completed.map((l) => (
                  <LoanCard key={l.id} loan={l} state={stateOf(l)} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
      {editor.element}
    </Page>
  )
}

function Mini({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[12.5px] text-muted-foreground">{label}</p>
      <p className="truncate text-lg font-semibold">{value}</p>
      {hint && <p className="truncate text-[12px] text-muted-foreground">{hint}</p>}
    </div>
  )
}

export function LoanStatusBadge({ state }: { state: LoanState }) {
  if (state.status === 'repaid') return <Badge variant="income">Repaid</Badge>
  if (state.status === 'closed') return <Badge variant="muted">Closed</Badge>
  if (state.status === 'ended')
    return <Badge variant="warning">{state.unconfirmedCount ? `Term ended · ${state.unconfirmedCount} unconfirmed` : 'Term ended'}</Badge>
  if (state.overdue.some((o) => o.missed)) return <Badge variant="expense">EMI missed</Badge>
  if (state.overdue.length) return <Badge variant="expense">{state.overdue.length === 1 ? 'EMI overdue' : `${state.overdue.length} EMIs overdue`}</Badge>
  if (state.next) return <Badge variant="muted">{formatDueIn(state.next.dueDate)}</Badge>
  return null
}

function LoanCard({ loan, state }: { loan: Loan; state: LoanState }) {
  const { money } = useRefData()
  return (
    <Link to="/plans/loans/$loanId" params={{ loanId: loan.id }} className="group block">
      <Card className="p-4 transition-colors group-hover:bg-accent/30">
        <div className="flex items-start gap-3">
          <IconBadge icon={LOAN_TYPE_ICONS[loan.type]} color={state.isCompleted ? 'slate' : 'indigo'} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-[15px] font-semibold">{loan.name}</p>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </div>
            <p className="truncate text-[12.5px] text-muted-foreground">
              {[loan.lender, LOAN_TYPE_LABELS[loan.type]].filter(Boolean).join(' · ')}
            </p>
          </div>
        </div>
        <div className="mt-4 flex items-end justify-between gap-3">
          <div>
            <p className="text-[12px] text-muted-foreground">{state.isCompleted ? 'Principal' : 'Outstanding'}</p>
            <p className="text-xl font-semibold tracking-tight">{money.format(state.isCompleted ? loan.principal : state.outstanding)}</p>
          </div>
          <div className="text-right">
            <p className="text-[12px] text-muted-foreground">EMI</p>
            <p className="font-semibold tabular-nums">{money.format(loan.emiAmount)}</p>
          </div>
        </div>
        <Progress value={state.principalRepaidPct} tone="income" className="mt-3 h-2" />
        <div className="mt-2 flex items-center justify-between gap-2 text-[12px] text-muted-foreground">
          <span>
            {state.paidCount} of {loan.tenureMonths} EMIs · {Math.round(state.principalRepaidPct)}% repaid
          </span>
          <LoanStatusBadge state={state} />
        </div>
        {!state.isCompleted && state.estimatedClosureDate && (
          <p className="mt-1 text-[12px] text-muted-foreground">
            Closes {formatDate(state.estimatedClosureDate, { month: 'short', year: 'numeric' })}
          </p>
        )}
      </Card>
    </Link>
  )
}
