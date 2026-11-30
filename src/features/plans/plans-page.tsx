import { Link } from '@tanstack/react-router'
import { CalendarClock, ChevronRight, CreditCard, Landmark, PiggyBank, Target, Wallet, type LucideIcon } from 'lucide-react'
import { Page, PageHeader, SectionTitle } from '@/components/shared/page'
import { Card } from '@/components/ui/card'
import { Progress, Skeleton } from '@/components/ui/misc'
import { useBudgets, useGoalContributions, useGoals, useMonthTransactions } from '@/features/data/queries'
import { useRefData } from '@/features/data/ref-data'
import { totalsByCategory } from '@/features/insights/stats'
import { currentMonthKey, formatDate, formatRelativeDay } from '@/lib/dates'
import { cn, groupBy, percent, sumBy } from '@/lib/utils'
import { CommitmentRow } from './commitment-row'
import { isAttention } from './commitments'
import { usePlans } from './use-plans'

export function PlansPage() {
  const plans = usePlans(30)
  const budgets = useBudgets()
  const goals = useGoals()
  const contributions = useGoalContributions()
  const monthTx = useMonthTransactions(currentMonthKey())
  const { money } = useRefData()

  if (!plans || !budgets || !goals || !contributions || !monthTx) {
    return (
      <Page>
        <PageHeader title="Plans" subtitle="Commitments, budgets & goals" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-32 rounded-2xl" />
          ))}
        </div>
      </Page>
    )
  }

  const attention = plans.commitments.filter(isAttention)
  const upcoming = plans.commitments.filter((c) => !isAttention(c) && c.daysUntil <= 30)
  const outflow = sumBy(upcoming.filter((c) => c.flow === 'expense'), (c) => c.amount)
  const inflow = sumBy(upcoming.filter((c) => c.flow === 'income'), (c) => c.amount)
  const byDay = groupBy(upcoming, (c) => c.dueDate)

  const nextBill = plans.commitments.find((c) => c.source === 'recurring' && c.flow === 'expense' && c.daysUntil >= 0)
  const nextIncome = plans.commitments.find((c) => c.source === 'recurring' && c.flow === 'income')
  const activeBills = plans.recurring.filter((r) => r.kind === 'expense' && plans.recurringStates.get(r.id)?.lifecycle === 'active').length

  const overall = budgets.find((b) => b.categoryId === null)
  const byCat = totalsByCategory(monthTx)
  const spent = sumBy(monthTx.filter((t) => t.type === 'expense'), (t) => t.amount)
  const budgetLimit = overall?.amount ?? sumBy(budgets, (b) => b.amount)
  const budgetSpent = overall ? spent : sumBy(budgets, (b) => byCat.get(b.categoryId!) ?? 0)

  const liveGoals = goals.filter((g) => g.status !== 'archived')
  const saved = sumBy(contributions.filter((c) => liveGoals.some((g) => g.id === c.goalId)), (c) => c.amount)
  const goalTarget = sumBy(liveGoals, (g) => g.targetAmount)

  const cardDue = sumBy(plans.cardStates, (c) => c.amountDue)

  return (
    <Page>
      <PageHeader title="Plans" subtitle="Commitments, budgets & goals" />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Tile
          to="/plans/bills"
          icon={CalendarClock}
          tone="violet"
          title="Bills & subscriptions"
          value={`${money.format(Math.round(plans.totals.recurringExpenseMonthly))}/mo`}
          hint={nextBill ? `Next: ${nextBill.name} · ${formatRelativeDay(nextBill.dueDate)}` : `${activeBills} active`}
        />
        <Tile
          to="/plans/income"
          icon={Wallet}
          tone="emerald"
          title="Income"
          value={`${money.format(Math.round(plans.totals.recurringIncomeMonthly))}/mo`}
          hint={nextIncome ? `Next: ${nextIncome.name} · ${formatRelativeDay(nextIncome.dueDate)}` : 'Set up recurring income'}
        />
        <Tile
          to="/plans/loans"
          icon={Landmark}
          tone="indigo"
          title="Loans & EMIs"
          value={money.format(Math.round(plans.totals.loanOutstanding))}
          hint={
            plans.totals.activeLoanCount
              ? `${plans.totals.activeLoanCount} active · ${money.format(Math.round(plans.totals.emiMonthly))}/mo in EMIs`
              : 'No active loans'
          }
        />
        <Tile
          to="/plans/budgets"
          icon={Target}
          tone="amber"
          title="Budgets"
          value={budgets.length ? `${money.format(Math.max(0, budgetLimit - budgetSpent))} left` : 'Not set'}
          hint={budgets.length ? `${Math.round(percent(budgetSpent, budgetLimit))}% used this month` : 'Set monthly spending limits'}
          progress={budgets.length ? percent(budgetSpent, budgetLimit) : undefined}
        />
        <Tile
          to="/plans/goals"
          icon={PiggyBank}
          tone="sky"
          title="Savings goals"
          value={liveGoals.length ? money.format(saved) : 'No goals yet'}
          hint={liveGoals.length ? `${Math.round(percent(saved, goalTarget))}% of ${money.compact(goalTarget)} target` : 'Save towards something'}
          progress={liveGoals.length ? percent(saved, goalTarget) : undefined}
        />
        <Tile
          to="/more/accounts"
          icon={CreditCard}
          tone="rose"
          title="Credit cards"
          value={plans.cardStates.length ? money.format(cardDue) : 'No cards'}
          hint={
            plans.cardStates.length
              ? cardDue > 0
                ? `Bill due ${formatDate(plans.cardStates.find((c) => c.amountDue > 0)?.dueDate ?? '', { day: 'numeric', month: 'short' })}`
                : 'All statements paid'
              : 'Add a card to track bills'
          }
        />
      </div>

      {attention.length > 0 && (
        <section className="mt-6">
          <SectionTitle title={`Needs attention (${attention.length})`} />
          <Card className="p-1.5">
            {attention.map((c) => (
              <CommitmentRow key={c.key} c={c} showIcon />
            ))}
          </Card>
        </section>
      )}

      <section className="mt-6">
        <SectionTitle
          title="Next 30 days"
          action={
            <span className="text-[12.5px] text-muted-foreground tabular-nums">
              <span className="text-expense">−{money.compact(outflow)}</span>
              {inflow > 0 && <span className="ml-2 text-income">+{money.compact(inflow)}</span>}
            </span>
          }
        />
        {upcoming.length ? (
          <div className="grid gap-3">
            {[...byDay.entries()].map(([day, items]) => (
              <div key={day} className="grid grid-cols-1 gap-1.5 sm:grid-cols-[120px_minmax(0,1fr)] sm:gap-4">
                <p className="px-1 pt-3 text-[13px] font-semibold text-muted-foreground">
                  {formatRelativeDay(day)}
                  {/^[A-Za-z]+$/.test(formatRelativeDay(day)) && (
                    <span className="ml-1.5 font-normal sm:ml-0 sm:block">{formatDate(day, { day: 'numeric', month: 'short' })}</span>
                  )}
                </p>
                <Card className="p-1.5">
                  {items.map((c) => (
                    <CommitmentRow key={c.key} c={c} showIcon />
                  ))}
                </Card>
              </div>
            ))}
          </div>
        ) : (
          <Card className="px-4 py-10 text-center text-sm text-muted-foreground">Nothing scheduled in the next 30 days.</Card>
        )}
      </section>
    </Page>
  )
}

const TONES = {
  violet: 'bg-[color-mix(in_oklch,var(--cat-violet)_14%,transparent)] text-[var(--cat-violet)]',
  emerald: 'bg-income-soft text-income',
  indigo: 'bg-primary-soft text-primary',
  amber: 'bg-warning-soft text-warning',
  sky: 'bg-info-soft text-info',
  rose: 'bg-expense-soft text-expense',
} as const

function Tile({
  to,
  icon: Icon,
  tone,
  title,
  value,
  hint,
  progress,
}: {
  to: '/plans/bills' | '/plans/income' | '/plans/loans' | '/plans/budgets' | '/plans/goals' | '/more/accounts'
  icon: LucideIcon
  tone: keyof typeof TONES
  title: string
  value: string
  hint: string
  progress?: number
}) {
  return (
    <Link to={to} className="group">
      <Card className="flex h-full flex-col gap-3 p-4 transition-colors group-hover:bg-accent/30">
        <div className="flex items-center justify-between">
          <span className={cn('flex size-9 items-center justify-center rounded-xl', TONES[tone])}>
            <Icon className="size-[18px]" />
          </span>
          <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
        </div>
        <div>
          <p className="text-[13px] font-medium text-muted-foreground">{title}</p>
          <p className="mt-0.5 truncate text-xl font-semibold tracking-tight">{value}</p>
          <p className="mt-0.5 truncate text-[12.5px] text-muted-foreground">{hint}</p>
        </div>
        {progress !== undefined && <Progress value={progress} tone={tone === 'amber' ? 'auto' : 'income'} className="mt-auto h-1.5" />}
      </Card>
    </Link>
  )
}
