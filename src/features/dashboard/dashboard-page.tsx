import * as React from 'react'
import { Link, getRouteApi, useNavigate } from '@tanstack/react-router'
import { ArrowDownLeft, ArrowDownRight, ArrowRight, ArrowUpRight, CalendarClock, Landmark, Plus, Receipt, Sparkles, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState, MonthSwitcher, Page, PageHeader } from '@/components/shared/page'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress, Skeleton } from '@/components/ui/misc'
import { Segmented } from '@/components/ui/segmented'
import { COLOR_VAR } from '@/components/shared/icons'
import type { Budget, Transaction } from '@/db/schema'
import { budgetTotals, categoryBudgetRows } from '@/features/budgets/progress'
import { useBudgets, useMonthTransactions, useRecentTransactions } from '@/features/data/queries'
import { useRefData } from '@/features/data/ref-data'
import type { TrendMode } from '@/features/insights/charts'
import { generateInsights, type Insight } from '@/features/insights/engine'
import { InsightItem } from '@/features/insights/insight-item'
import { foldSlices, summarize, totalsByCategory, UNCATEGORIZED, untilDayOfMonth, type Slice } from '@/features/insights/stats'
import { CommitmentRow } from '@/features/plans/commitment-row'
import { isAttention } from '@/features/plans/commitments'
import { usePlans, type PlansData } from '@/features/plans/use-plans'
import { loadSampleData } from '@/features/settings/data-management'
import { TransactionRow } from '@/features/transactions/transaction-row'
import { useTransactionSheet } from '@/features/transactions/transaction-sheet'
import { addMonthKey, currentMonthKey, daysInMonthKey, formatMonth, greeting } from '@/lib/dates'
import { reportError } from '@/lib/report-error'
import { change, cn, percent, pluralize, sumBy } from '@/lib/utils'

// Recharts is the largest dependency; load it after the overview's numbers are on screen.
const SpendingTrendChart = React.lazy(() => import('@/features/insights/charts').then((m) => ({ default: m.SpendingTrendChart })))
const CategoryDonut = React.lazy(() => import('@/features/insights/charts').then((m) => ({ default: m.CategoryDonut })))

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
        <DashboardContent month={month} current={current} previous={previous} plans={plans} budgets={budgets} recent={recent} />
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
  budgets: Budget[]
  recent: Transaction[]
}) {
  const { money, categoryMap } = useRefData()
  const today = plans.today
  const isCurrent = today.startsWith(month)
  const dayCut = isCurrent ? Number(today.slice(8, 10)) : daysInMonthKey(month)
  // Current-month figures are compared with the same days of last month.
  const comparablePrevious = isCurrent ? untilDayOfMonth(previous, dayCut) : previous

  const cur = summarize(current)
  const prev = summarize(comparablePrevious)
  const prevKey = addMonthKey(month, -1)
  const comparedDays = Math.min(dayCut, daysInMonthKey(prevKey))
  // Compact but exact: "vs Oct 1–30" while the month is in progress, "vs Oct" for past months.
  const vsLabel = `vs ${formatMonth(prevKey, 'short', false)}${comparedDays < daysInMonthKey(prevKey) ? ` 1–${comparedDays}` : ''}`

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
  const hasBudgets = budgets.length > 0

  // Mobile reads top to bottom: position → what needs paying → where money went → details.
  // From md up, dense packing fills the grid without gaps.
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-flow-dense md:grid-cols-2 lg:grid-cols-3 lg:gap-5">
      <HeroCard
        month={month}
        isCurrent={isCurrent}
        income={cur.income}
        expense={cur.expense}
        savingsRate={cur.savingsRate}
        incomeChange={change(cur.income, prev.income)}
        expenseChange={change(cur.expense, prev.expense)}
        vsLabel={vsLabel}
      />
      <UpcomingCard plans={plans} />
      <SpendingCard className="md:col-span-2" month={month} current={current} previous={previous} today={today} />
      <CategoryCard month={month} current={current} total={cur.expense} />
      {hasBudgets && (
        <BudgetCard budgets={budgets} current={current} isCurrent={isCurrent} daysLeft={daysInMonthKey(month) - dayCut} />
      )}
      <InsightsCard month={month} insights={insights} />
      <Card className={hasBudgets ? 'lg:col-span-2' : 'md:col-span-2 lg:col-span-3'}>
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

function HeroDelta({ value, goodWhen, label }: { value: number | null; goodWhen: 'up' | 'down'; label: string }) {
  if (value === null || !Number.isFinite(value)) return null
  const rounded = Math.round(value)
  if (Math.abs(rounded) < 1) return <p className="mt-0.5 text-[12px] text-hero-muted">Same as {label.replace(/^vs /, '')}</p>
  const up = rounded > 0
  const good = goodWhen === 'up' ? up : !up
  const Icon = up ? ArrowUpRight : ArrowDownRight
  return (
    <p className="mt-0.5 flex items-center gap-0.5 text-[12px] text-hero-muted">
      <Icon className={cn('size-3.5', good ? 'text-hero-income' : 'text-hero-expense')} strokeWidth={2.4} aria-hidden />
      <span className="font-semibold text-hero-foreground tabular-nums">{Math.abs(rounded)}%</span>
      <span className="ml-1 truncate">{label}</span>
    </p>
  )
}

function HeroCard({
  month,
  isCurrent,
  income,
  expense,
  savingsRate,
  incomeChange,
  expenseChange,
  vsLabel,
}: {
  month: string
  isCurrent: boolean
  income: number
  expense: number
  savingsRate: number | null
  incomeChange: number | null
  expenseChange: number | null
  vsLabel: string
}) {
  const { money } = useRefData()
  const net = income - expense
  const spentPct = income > 0 ? Math.min(100, (expense / income) * 100) : 0
  return (
    <section
      aria-label="This month"
      className="relative flex flex-col overflow-hidden rounded-3xl bg-hero p-5 text-hero-foreground shadow-float sm:p-6"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full opacity-40 blur-3xl"
        style={{ background: 'radial-gradient(circle, oklch(0.6 0.2 275) 0%, transparent 70%)' }}
      />
      <div className="relative flex flex-1 flex-col">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] font-medium text-hero-muted">
            {isCurrent ? 'Left this month' : `Net savings · ${formatMonth(month, 'short')}`}
          </p>
          {savingsRate !== null && (
            <span className="rounded-full bg-white/12 px-2.5 py-1 text-[11.5px] font-semibold">
              {savingsRate >= 0 ? `${Math.round(savingsRate)}% saved` : 'Overspent'}
            </span>
          )}
        </div>
        <p className="mt-1.5 truncate text-[40px] leading-none font-semibold tracking-tight tabular-nums sm:text-[44px]">{money.format(net)}</p>
        {income > 0 && (
          <div className="mt-5">
            <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full bg-hero-foreground/90 transition-[width] duration-700" style={{ width: `${spentPct}%` }} />
            </div>
            <p className="mt-2 text-[12px] text-hero-muted">You've spent {Math.round(percent(expense, income))}% of your income</p>
          </div>
        )}
        <div className="mt-auto pt-5">
        <div className="grid grid-cols-2 gap-3 border-t border-white/12 pt-4">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[12px] text-hero-muted">
              <ArrowDownLeft className="size-3.5 text-hero-income" aria-hidden /> Income
            </p>
            <p className="mt-0.5 truncate text-lg font-semibold tabular-nums">{money.format(income)}</p>
            <HeroDelta value={incomeChange} goodWhen="up" label={vsLabel} />
          </div>
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[12px] text-hero-muted">
              <ArrowUpRight className="size-3.5 text-hero-expense" aria-hidden /> Expenses
            </p>
            <p className="mt-0.5 truncate text-lg font-semibold tabular-nums">{money.format(expense)}</p>
            <HeroDelta value={expenseChange} goodWhen="down" label={vsLabel} />
          </div>
        </div>
        </div>
      </div>
    </section>
  )
}

const TREND_DESCRIPTIONS: Record<TrendMode, string> = {
  daily: 'Spent each day this month',
  weekly: 'Week by week, against last month',
  pace: 'Running total, against last month',
}

function SpendingCard({
  month,
  current,
  previous,
  today,
  className,
}: {
  month: string
  current: Transaction[]
  previous: Transaction[]
  today: string
  className?: string
}) {
  const [mode, setMode] = React.useState<TrendMode>('daily')
  return (
    <Card className={className}>
      <CardHeader className="flex-wrap">
        <div>
          <CardTitle>Spending</CardTitle>
          <CardDescription className="mt-0.5">{TREND_DESCRIPTIONS[mode]}</CardDescription>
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
        <React.Suspense fallback={<Skeleton className="h-48" />}>
          <SpendingTrendChart monthKey={month} current={current} previous={previous} today={today} mode={mode} />
        </React.Suspense>
      </CardContent>
    </Card>
  )
}

function CategoryCard({ month, current, total }: { month: string; current: Transaction[]; total: number }) {
  const { money, categoryMap } = useRefData()
  const slices: Slice[] = [...totalsByCategory(current).entries()].map(([id, value]) => {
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
            <React.Suspense fallback={<Skeleton className="mx-auto aspect-square w-full max-w-[180px] rounded-full" />}>
              <CategoryDonut slices={folded} centerLabel="Spent" centerValue={money.compact(total)} className="mx-auto max-w-[180px]" />
            </React.Suspense>
            <ul className="grid gap-2.5">
              {folded.map((s) => (
                <li key={s.key} className="flex items-center gap-2.5 text-sm">
                  <span className="size-2.5 shrink-0 rounded-[4px]" style={{ background: COLOR_VAR[s.color] }} />
                  <span className="min-w-0 flex-1 truncate font-medium">{s.name}</span>
                  <span className="font-semibold tabular-nums">{money.format(s.value)}</span>
                  <span className="w-9 text-right text-[12px] text-muted-foreground tabular-nums">{Math.round((s.value / total) * 100)}%</span>
                </li>
              ))}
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
  isCurrent,
  daysLeft,
}: {
  budgets: Budget[]
  current: Transaction[]
  isCurrent: boolean
  daysLeft: number
}) {
  const { money, categoryMap } = useRefData()
  const totals = budgetTotals(budgets, current)
  if (!totals) return null
  const over = totals.remaining < 0
  const rows = categoryBudgetRows(budgets, current, categoryMap).slice(0, 4)

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>Budget</CardTitle>
        <Link to="/plans/budgets" className="text-[13px] font-medium text-primary hover:underline">
          Manage
        </Link>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div>
          <div className="flex items-baseline justify-between gap-2">
            <span className={cn('text-2xl font-semibold tracking-tight', over && 'text-expense')}>
              {money.format(Math.abs(totals.remaining))} {over ? 'over' : 'left'}
            </span>
            <span className="text-[13px] text-muted-foreground tabular-nums">{Math.round(totals.pct)}% used</span>
          </div>
          <p className="mb-2 text-[12.5px] text-muted-foreground">
            {money.format(totals.spent)} of {money.format(totals.limit)}
            {isCurrent && !over && ` · ${pluralize(daysLeft + 1, 'day')} to go`}
          </p>
          <Progress value={totals.pct} tone="auto" className="h-2.5" />
        </div>
        {rows.length > 0 && (
          <ul className="grid gap-3">
            {rows.map(({ budget, spent, category, pct }) => (
              <li key={budget.id} className="grid gap-1.5">
                <div className="flex items-center justify-between gap-2 text-[13px]">
                  <span className="flex min-w-0 items-center gap-2 font-medium">
                    <span className="size-2 shrink-0 rounded-full" style={{ background: COLOR_VAR[category?.color ?? 'slate'] }} />
                    <span className="truncate">{category?.name ?? 'Category'}</span>
                  </span>
                  <span className="shrink-0 text-muted-foreground tabular-nums">
                    {money.format(spent)} / {money.format(budget.amount)}
                  </span>
                </div>
                <Progress value={pct} tone="auto" className="h-1.5" />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

function InsightsCard({ month, insights }: { month: string; insights: Insight[] }) {
  return (
    <Card>
      <CardHeader className="pb-0">
        <CardTitle>Insights</CardTitle>
        <Link to="/insights" search={{ month }} className="text-[13px] font-medium text-primary hover:underline">
          More
        </Link>
      </CardHeader>
      <CardContent className="divide-y pt-1">
        {insights.length ? (
          insights.slice(0, 3).map((i) => <InsightItem key={i.id} insight={i} />)
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">Insights appear as you add transactions.</p>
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
    <Card>
      <CardHeader className="pb-1">
        <div className="min-w-0">
          <CardTitle>Upcoming payments</CardTitle>
          {list.length > 0 && (
            <p className="mt-1 text-[12.5px] text-muted-foreground">
              {money.format(dueTotal)} due in 30 days
              {attention.length > 0 && <span className="font-medium text-expense"> · {attention.length} need attention</span>}
            </p>
          )}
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
  const loadSample = async () => {
    setLoading(true)
    try {
      await loadSampleData()
      toast.success('Sample data loaded — erase it any time from More › Your data')
    } catch (err) {
      reportError(err, "Couldn't load the sample data. Please try again.")
    } finally {
      setLoading(false)
    }
  }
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
              onClick={() => void loadSample()}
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
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <Skeleton className="h-64 rounded-3xl" />
      <Skeleton className="h-64 rounded-2xl" />
      <Skeleton className="h-72 rounded-2xl md:col-span-2" />
    </div>
  )
}
