import * as React from 'react'
import { Link, getRouteApi, useNavigate } from '@tanstack/react-router'
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  CalendarRange,
  Landmark,
  PiggyBank,
  Plus,
  Receipt,
  Sparkles,
  Target,
  Wallet,
} from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState, MonthSwitcher, Page, PageHeader } from '@/components/shared/page'
import { Delta, StatCard } from '@/components/shared/stat'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress, Skeleton } from '@/components/ui/misc'
import { Segmented } from '@/components/ui/segmented'
import { COLOR_VAR } from '@/components/shared/icons'
import { useBudgets, useMonthTransactions, useRecentTransactions } from '@/features/data/queries'
import { useRefData } from '@/features/data/ref-data'
import { CategoryDonut, SpendingTrendChart, foldSlices, type Slice, type TrendMode } from '@/features/insights/charts'
import { generateInsights } from '@/features/insights/engine'
import { InsightItem } from '@/features/insights/insight-item'
import { summarize, totalsByCategory, UNCATEGORIZED, untilDayOfMonth } from '@/features/insights/stats'
import { CommitmentRow } from '@/features/plans/commitment-row'
import { isAttention } from '@/features/plans/commitments'
import { usePlans, type PlansData } from '@/features/plans/use-plans'
import { loadSampleData } from '@/features/settings/data-management'
import { TransactionRow } from '@/features/transactions/transaction-row'
import { useTransactionSheet } from '@/features/transactions/transaction-sheet'
import { addMonthKey, currentMonthKey, daysInMonthKey, formatMonth, greeting, monthEnd } from '@/lib/dates'
import { change, cn, percent, pluralize, sumBy } from '@/lib/utils'
import type { Transaction } from '@/db/schema'

const route = getRouteApi('/')

export function DashboardPage() {
  const search = route.useSearch()
  const navigate = useNavigate()
  const { settings } = useRefData()
  const month = search.month ?? currentMonthKey()
  const setMonth = (m: string) =>
    void navigate({ to: '/', search: m === currentMonthKey() ? {} : { month: m }, replace: true })

  const current = useMonthTransactions(month)
  const previous = useMonthTransactions(addMonthKey(month, -1))
  const plans = usePlans(35)
  const budgets = useBudgets()
  const recent = useRecentTransactions(6)

  const loading = !current || !previous || !plans || !budgets || !recent
  const firstRun = !loading && recent.length === 0 && plans.recurring.length === 0 && plans.loans.length === 0

  return (
    <Page>
      <PageHeader
        subtitle={`${greeting()}${settings.name ? `, ${settings.name}` : ''}`}
        title="Overview"
        actions={<MonthSwitcher value={month} onChange={setMonth} />}
      />
      {loading ? (
        <DashboardSkeleton />
      ) : firstRun ? (
        <WelcomeCard />
      ) : (
        <DashboardContent
          month={month}
          current={current}
          previous={previous}
          plans={plans}
          budgets={budgets}
          recent={recent}
        />
      )}
    </Page>
  )
}

function DashboardContent({
  month,
  current,
  previous,
  plans,
  budgets,
  recent,
}: {
  month: string
  current: Transaction[]
  previous: Transaction[]
  plans: PlansData
  budgets: NonNullable<ReturnType<typeof useBudgets>>
  recent: Transaction[]
}) {
  const { money, categoryMap } = useRefData()
  const navigate = useNavigate()
  const today = plans.today
  const isCurrent = today.startsWith(month)
  const dayCut = isCurrent ? Number(today.slice(8, 10)) : daysInMonthKey(month)

  const cur = summarize(current)
  const prevFull = summarize(previous)
  const prevSame = summarize(isCurrent ? untilDayOfMonth(previous, dayCut) : previous)
  const vsLabel = isCurrent ? 'vs same time last month' : 'vs last month'

  // Commitments still to come this month (or within 30 days when viewing other months).
  const end = monthEnd(month)
  const monthCommitments = plans.commitments.filter((c) => c.flow === 'expense' && (isCurrent ? c.dueDate <= end : c.daysUntil <= 30))
  const upcomingTotal = sumBy(monthCommitments, (c) => c.amount)

  const insights = generateInsights({
    monthKey: month,
    today,
    current,
    previous,
    categoryMap,
    budgets,
    commitments: plans.commitments,
    recurring: plans.recurring,
    recurringStates: plans.recurringStates,
    money,
  })

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-flow-dense lg:grid-cols-3 lg:gap-5">
      <HeroCard month={month} isCurrent={isCurrent} income={cur.income} expense={cur.expense} savingsRate={cur.savingsRate} />

      <div className="grid grid-cols-2 gap-3 lg:col-span-2 lg:gap-4">
        <StatCard
          label="Income"
          icon={ArrowDownLeft}
          tone="income"
          value={money.format(cur.income)}
          footer={<Delta value={change(cur.income, isCurrent ? prevSame.income : prevFull.income)} suffix={vsLabel} />}
        />
        <StatCard
          label="Expenses"
          icon={ArrowUpRight}
          tone="expense"
          value={money.format(cur.expense)}
          footer={<Delta value={change(cur.expense, prevSame.expense)} goodWhen="down" suffix={vsLabel} />}
        />
        <StatCard
          label="Savings"
          icon={PiggyBank}
          tone="primary"
          value={money.format(cur.net)}
          footer={
            <span className="text-muted-foreground">
              {cur.savingsRate === null ? 'No income recorded yet' : `${Math.round(cur.savingsRate)}% savings rate`}
              {cur.savingsRate !== null && prevFull.savingsRate !== null && (
                <span className={cn('ml-1 font-semibold', cur.savingsRate >= prevFull.savingsRate ? 'text-income' : 'text-expense')}>
                  ({cur.savingsRate >= prevFull.savingsRate ? '+' : '−'}
                  {Math.abs(Math.round(cur.savingsRate - prevFull.savingsRate))} pts)
                </span>
              )}
            </span>
          }
        />
        <StatCard
          label={isCurrent ? 'Due this month' : 'Due in 30 days'}
          icon={CalendarClock}
          tone="warning"
          value={money.format(upcomingTotal)}
          onClick={() => void navigate({ to: '/plans' })}
          footer={
            <span className="text-muted-foreground">
              {monthCommitments.length ? `${pluralize(monthCommitments.length, 'payment')} remaining` : 'Nothing pending'}
            </span>
          }
        />
      </div>

      <SpendingCard month={month} current={current} previous={previous} today={today} spent={cur.expense} prevSame={prevSame.expense} vsLabel={vsLabel} />

      <UpcomingCard plans={plans} />

      <CategoryCard month={month} current={current} previous={isCurrent ? untilDayOfMonth(previous, dayCut) : previous} total={cur.expense} />

      <BudgetCard budgets={budgets} current={current} total={cur.expense} isCurrent={isCurrent} daysLeft={daysInMonthKey(month) - dayCut} />

      <Card className="lg:col-span-1">
        <CardHeader className="pb-0">
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="size-4 text-primary" /> Insights
          </CardTitle>
          <Link to="/insights" search={{ month }} className="text-[13px] font-medium text-primary hover:underline">
            More
          </Link>
        </CardHeader>
        <CardContent className="divide-y pt-1">
          {insights.length ? (
            insights.slice(0, 4).map((i) => <InsightItem key={i.id} insight={i} />)
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">Insights appear as you add transactions.</p>
          )}
        </CardContent>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader className="pb-1">
          <CardTitle>Recent transactions</CardTitle>
          <Link to="/transactions" className="flex items-center gap-1 text-[13px] font-medium text-primary hover:underline">
            View all <ArrowRight className="size-3.5" />
          </Link>
        </CardHeader>
        <CardContent className="px-3 pb-3">
          {recent.length ? (
            recent.map((t) => <TransactionRow key={t.id} tx={t} showDate />)
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">No transactions yet.</p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function HeroCard({
  month,
  isCurrent,
  income,
  expense,
  savingsRate,
}: {
  month: string
  isCurrent: boolean
  income: number
  expense: number
  savingsRate: number | null
}) {
  const { money } = useRefData()
  const net = income - expense
  const spentPct = income > 0 ? Math.min(100, (expense / income) * 100) : 0
  return (
    <div className="relative overflow-hidden rounded-3xl bg-hero p-5 text-hero-foreground shadow-float sm:p-6">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full opacity-40 blur-3xl"
        style={{ background: 'radial-gradient(circle, oklch(0.6 0.2 275) 0%, transparent 70%)' }}
      />
      <div className="relative">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] font-medium text-hero-muted">
            {isCurrent ? 'Remaining this month' : `Net savings · ${formatMonth(month, 'short')}`}
          </p>
          {savingsRate !== null && (
            <span className="rounded-full bg-white/12 px-2.5 py-1 text-[11.5px] font-semibold">
              {savingsRate >= 0 ? `${Math.round(savingsRate)}% saved` : 'Overspent'}
            </span>
          )}
        </div>
        <p className="mt-1.5 text-[40px] leading-none font-semibold tracking-tight sm:text-[44px]">{money.format(net)}</p>
        {income > 0 && (
          <div className="mt-5">
            <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full bg-hero-foreground/90 transition-[width] duration-700" style={{ width: `${spentPct}%` }} />
            </div>
            <p className="mt-2 text-[12px] text-hero-muted">You've spent {Math.round(percent(expense, income))}% of your income</p>
          </div>
        )}
        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/12 pt-4">
          <div>
            <p className="flex items-center gap-1.5 text-[12px] text-hero-muted">
              <ArrowDownLeft className="size-3.5 text-hero-income" /> Income
            </p>
            <p className="mt-0.5 text-lg font-semibold">{money.format(income)}</p>
          </div>
          <div>
            <p className="flex items-center gap-1.5 text-[12px] text-hero-muted">
              <ArrowUpRight className="size-3.5 text-hero-expense" /> Expenses
            </p>
            <p className="mt-0.5 text-lg font-semibold">{money.format(expense)}</p>
          </div>
        </div>
      </div>
    </div>
  )
}

function SpendingCard({
  month,
  current,
  previous,
  today,
  spent,
  prevSame,
  vsLabel,
}: {
  month: string
  current: Transaction[]
  previous: Transaction[]
  today: string
  spent: number
  prevSame: number
  vsLabel: string
}) {
  const { money } = useRefData()
  const [mode, setMode] = React.useState<TrendMode>('daily')
  return (
    <Card className="lg:col-span-2">
      <CardHeader className="flex-wrap">
        <div>
          <CardTitle>Spending</CardTitle>
          <p className="mt-1 text-2xl font-semibold tracking-tight">{money.format(spent)}</p>
          <div className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
            <Delta value={change(spent, prevSame)} goodWhen="down" />
            <span>
              {vsLabel} ({money.format(prevSame)})
            </span>
          </div>
        </div>
        <Segmented
          size="sm"
          aria-label="Spending view"
          className="w-auto"
          value={mode}
          onValueChange={setMode}
          options={[
            { value: 'daily', label: 'Daily' },
            { value: 'weekly', label: 'Weekly' },
            { value: 'pace', label: 'Pace' },
          ]}
        />
      </CardHeader>
      <CardContent>
        <SpendingTrendChart monthKey={month} current={current} previous={previous} today={today} mode={mode} />
      </CardContent>
    </Card>
  )
}

function CategoryCard({
  month,
  current,
  previous,
  total,
}: {
  month: string
  current: Transaction[]
  previous: Transaction[]
  total: number
}) {
  const { money, categoryMap } = useRefData()
  const curCats = totalsByCategory(current)
  const prevCats = totalsByCategory(previous)
  const slices: Slice[] = [...curCats.entries()].map(([id, value]) => {
    const c = id === UNCATEGORIZED ? undefined : categoryMap.get(id)
    return { key: id, name: c?.name ?? 'Uncategorized', value, color: c?.color ?? 'slate' }
  })
  const folded = foldSlices(slices, 5)

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>Where your money went</CardTitle>
        <Link to="/insights" search={{ month }} className="text-[13px] font-medium text-primary hover:underline">
          Details
        </Link>
      </CardHeader>
      <CardContent>
        {total > 0 ? (
          <div className="grid gap-4">
            <CategoryDonut slices={folded} centerLabel="Spent" centerValue={money.compact(total)} className="mx-auto max-w-[180px]" />
            <ul className="grid gap-2.5">
              {folded.map((s) => {
                const delta = s.key === '__other__' ? null : change(s.value, prevCats.get(s.key) ?? 0)
                return (
                  <li key={s.key} className="flex items-center gap-2.5 text-sm">
                    <span className="size-2.5 shrink-0 rounded-[4px]" style={{ background: COLOR_VAR[s.color] }} />
                    <span className="min-w-0 flex-1 truncate font-medium">{s.name}</span>
                    {delta !== null && <Delta value={delta} goodWhen="down" className="text-[11.5px]" />}
                    <span className="w-20 text-right font-semibold tabular-nums">{money.format(s.value)}</span>
                    <span className="w-9 text-right text-[12px] text-muted-foreground tabular-nums">
                      {Math.round((s.value / total) * 100)}%
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
        ) : (
          <EmptyState compact icon={Receipt} title="No spending yet" description="Your category breakdown appears here." />
        )}
      </CardContent>
    </Card>
  )
}

function BudgetCard({
  budgets,
  current,
  total,
  isCurrent,
  daysLeft,
}: {
  budgets: NonNullable<ReturnType<typeof useBudgets>>
  current: Transaction[]
  total: number
  isCurrent: boolean
  daysLeft: number
}) {
  const { money, categoryMap } = useRefData()
  const overall = budgets.find((b) => b.categoryId === null)
  const categoryBudgets = budgets.filter((b) => b.categoryId !== null)
  const byCat = totalsByCategory(current)
  const overallLimit = overall?.amount ?? sumBy(categoryBudgets, (b) => b.amount)
  const overallSpent = overall ? total : sumBy(categoryBudgets, (b) => byCat.get(b.categoryId!) ?? 0)
  const rows = categoryBudgets
    .map((b) => ({ b, spent: byCat.get(b.categoryId!) ?? 0, cat: categoryMap.get(b.categoryId!) }))
    .sort((a, b) => b.spent / b.b.amount - a.spent / a.b.amount)
    .slice(0, 4)

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2">
          <Target className="size-4 text-primary" /> Budget
        </CardTitle>
        <Link to="/plans/budgets" className="text-[13px] font-medium text-primary hover:underline">
          Manage
        </Link>
      </CardHeader>
      <CardContent>
        {budgets.length === 0 ? (
          <EmptyState
            compact
            icon={Target}
            title="No budgets yet"
            description="Set monthly limits to track how much you can still spend."
            action={
              <Button size="sm" variant="soft" asChild>
                <Link to="/plans/budgets">Set a budget</Link>
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4">
            <div>
              <div className="flex items-baseline justify-between">
                <span className={cn('text-2xl font-semibold tracking-tight', overallSpent > overallLimit && 'text-expense')}>
                  {overallSpent > overallLimit ? `${money.format(overallSpent - overallLimit)} over` : `${money.format(overallLimit - overallSpent)} left`}
                </span>
                <span className="text-[13px] text-muted-foreground tabular-nums">
                  {Math.round(percent(overallSpent, overallLimit))}% used
                </span>
              </div>
              <p className="mb-2 text-[12.5px] text-muted-foreground">
                {money.format(overallSpent)} spent of {money.format(overallLimit)}
                {isCurrent && overallSpent <= overallLimit && ` · ${pluralize(daysLeft + 1, 'day')} to go`}
              </p>
              <Progress value={percent(overallSpent, overallLimit)} tone="auto" className="h-2.5" />
            </div>
            {rows.length > 0 && (
              <ul className="grid gap-3">
                {rows.map(({ b, spent, cat }) => (
                  <li key={b.id} className="grid gap-1.5">
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="flex items-center gap-2 font-medium">
                        <span className="size-2 rounded-full" style={{ background: COLOR_VAR[cat?.color ?? 'slate'] }} />
                        {cat?.name ?? 'Category'}
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {money.format(spent)} / {money.format(b.amount)}
                      </span>
                    </div>
                    <Progress value={percent(spent, b.amount)} tone="auto" className="h-1.5" />
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function UpcomingCard({ plans }: { plans: PlansData }) {
  const { money } = useRefData()
  const attention = plans.commitments.filter(isAttention)
  const soon = plans.commitments.filter((c) => !isAttention(c) && c.daysUntil <= 30)
  const list = [...attention, ...soon].slice(0, 6)
  const dueTotal = sumBy(
    [...attention, ...soon].filter((c) => c.flow === 'expense'),
    (c) => c.amount,
  )
  return (
    <Card className="lg:row-span-2">
      <CardHeader className="pb-1">
        <div>
          <CardTitle className="flex items-center gap-2">
            <CalendarRange className="size-4 text-primary" /> Upcoming payments
          </CardTitle>
          <p className="mt-1 text-[12.5px] text-muted-foreground">
            {money.format(dueTotal)} due in the next 30 days
            {attention.length > 0 && <span className="font-medium text-expense"> · {attention.length} need attention</span>}
          </p>
        </div>
        <Link to="/plans" className="text-[13px] font-medium text-primary hover:underline">
          All
        </Link>
      </CardHeader>
      <CardContent className="px-3 pb-3">
        {list.length ? (
          <div className="divide-y divide-border/60">
            {list.map((c) => (
              <CommitmentRow key={c.key} c={c} />
            ))}
          </div>
        ) : (
          <EmptyState
            compact
            icon={CalendarClock}
            title="Nothing due soon"
            description="Add rent, bills, subscriptions and EMIs to see them here."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button size="sm" variant="soft" asChild>
                  <Link to="/plans/bills">Add a bill</Link>
                </Button>
                <Button size="sm" variant="outline" asChild>
                  <Link to="/plans/loans">
                    <Landmark /> Add a loan
                  </Link>
                </Button>
              </div>
            }
          />
        )}
      </CardContent>
    </Card>
  )
}

function WelcomeCard() {
  const { openTransaction } = useTransactionSheet()
  const navigate = useNavigate()
  const [loading, setLoading] = React.useState(false)
  const steps = [
    { icon: Plus, title: 'Add your first expense', text: 'It takes a few seconds.', onClick: () => openTransaction({ type: 'expense' }) },
    { icon: Wallet, title: 'Set up your salary', text: 'Recurring income with expected dates.', onClick: () => void navigate({ to: '/plans/income' }) },
    { icon: CalendarClock, title: 'Add bills & subscriptions', text: 'Rent, utilities, OTT, insurance.', onClick: () => void navigate({ to: '/plans/bills' }) },
    { icon: Landmark, title: 'Track a loan or EMI', text: 'See progress and closure dates.', onClick: () => void navigate({ to: '/plans/loans' }) },
  ]
  return (
    <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
      <div className="relative overflow-hidden rounded-3xl bg-hero p-6 text-hero-foreground shadow-float sm:p-8">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-20 -bottom-24 size-72 rounded-full opacity-40 blur-3xl"
          style={{ background: 'radial-gradient(circle, oklch(0.6 0.2 275) 0%, transparent 70%)' }}
        />
        <div className="relative max-w-md">
          <p className="text-[13px] font-medium text-hero-muted">Welcome to Finzo</p>
          <h2 className="mt-2 text-[28px] leading-tight font-bold tracking-tight">Your money, clearly.</h2>
          <p className="mt-3 text-[15px] leading-relaxed text-hero-muted">
            Track spending, plan bills and EMIs, and see where your money goes. Everything stays on this device and works
            offline.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button className="bg-white text-[oklch(0.25_0.08_272)] hover:bg-white/90" onClick={() => openTransaction({ type: 'expense' })}>
              <Plus /> Add a transaction
            </Button>
            <Button
              variant="ghost"
              className="text-hero-foreground hover:bg-white/10 hover:text-hero-foreground"
              disabled={loading}
              onClick={async () => {
                setLoading(true)
                try {
                  await loadSampleData()
                  toast.success('Sample data loaded — reset it any time from More › Data')
                } finally {
                  setLoading(false)
                }
              }}
            >
              <Sparkles /> {loading ? 'Loading…' : 'Explore with sample data'}
            </Button>
          </div>
        </div>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Get set up</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-1 px-3">
          {steps.map((s) => (
            <button
              key={s.title}
              type="button"
              onClick={s.onClick}
              className="flex items-center gap-3 rounded-xl px-2 py-3 text-left transition-colors hover:bg-accent"
            >
              <span className="flex size-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
                <s.icon className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-medium">{s.title}</span>
                <span className="block text-[13px] text-muted-foreground">{s.text}</span>
              </span>
              <ArrowRight className="size-4 text-muted-foreground" />
            </button>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Skeleton className="h-56 rounded-3xl" />
      <div className="grid grid-cols-2 gap-3 lg:col-span-2">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[104px] rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-2xl lg:col-span-2" />
      <Skeleton className="h-72 rounded-2xl" />
    </div>
  )
}
