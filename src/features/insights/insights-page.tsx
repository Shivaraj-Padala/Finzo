import * as React from 'react'
import { getRouteApi, useNavigate } from '@tanstack/react-router'
import { ChartPie } from 'lucide-react'
import { EmptyState, MonthSwitcher, Page, PageHeader, SectionTitle } from '@/components/shared/page'
import { Delta } from '@/components/shared/stat'
import { IconBadge } from '@/components/shared/icon-badge'
import { COLOR_VAR, PAYMENT_METHOD_ICONS, getIcon } from '@/components/shared/icons'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/misc'
import { Segmented } from '@/components/ui/segmented'
import { useBudgets, useTransactionsBetween } from '@/features/data/queries'
import { useRefData } from '@/features/data/ref-data'
import { usePlans } from '@/features/plans/use-plans'
import { TransactionRow } from '@/features/transactions/transaction-row'
import { addMonthKey, currentMonthKey, daysInMonthKey, formatDate, formatMonth, monthStart } from '@/lib/dates'
import { change, cn } from '@/lib/utils'
import {
  CashflowChart,
  CategoryDonut,
  ColumnsChart,
  RankedBars,
  SavingsRateChart,
  SpendingTrendChart,
  type TrendMode,
} from './charts'
import { generateInsights } from './engine'
import { InsightItem } from './insight-item'
import { dailyExpenses, expensesByWeekday, foldSlices, summarize, totalsBy, totalsByCategory, UNCATEGORIZED, untilDayOfMonth, type Slice } from './stats'

const route = getRouteApi('/insights')
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
/** Insights are sorted by importance; the rest are one tap away. */
const INSIGHTS_PREVIEW = 5

export function InsightsPage() {
  const search = route.useSearch()
  const navigate = useNavigate()
  const month = search.month ?? currentMonthKey()
  const setMonth = (m: string) => void navigate({ to: '/insights', search: m === currentMonthKey() ? {} : { month: m }, replace: true })

  const historyStart = monthStart(addMonthKey(month, -5))
  const historyEnd = monthStart(addMonthKey(month, 1))
  const history = useTransactionsBetween(historyStart, historyEnd)
  const plans = usePlans(35)
  const budgets = useBudgets()

  return (
    <Page>
      <PageHeader title="Insights" subtitle="Monthly summary" actions={<MonthSwitcher value={month} onChange={setMonth} />} />
      {!history || !plans || !budgets ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-40 rounded-2xl lg:col-span-2" />
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      ) : (
        <InsightsContent month={month} history={history} plans={plans} budgets={budgets} />
      )}
    </Page>
  )
}

function InsightsContent({
  month,
  history,
  plans,
  budgets,
}: {
  month: string
  history: NonNullable<ReturnType<typeof useTransactionsBetween>>
  plans: NonNullable<ReturnType<typeof usePlans>>
  budgets: NonNullable<ReturnType<typeof useBudgets>>
}) {
  const { money, categoryMap, paymentMethodMap } = useRefData()
  const [trendMode, setTrendMode] = React.useState<TrendMode>('daily')
  const [flowMode, setFlowMode] = React.useState<'cashflow' | 'rate'>('cashflow')
  const [allInsights, setAllInsights] = React.useState(false)
  const today = plans.today
  const prevKey = addMonthKey(month, -1)
  const current = history.filter((t) => t.date.startsWith(month))
  const previous = history.filter((t) => t.date.startsWith(prevKey))
  const isCurrent = today.startsWith(month)
  const dayCut = isCurrent ? Number(today.slice(8, 10)) : daysInMonthKey(month)
  const comparablePrev = isCurrent ? untilDayOfMonth(previous, dayCut) : previous

  const cur = summarize(current)
  const prev = summarize(comparablePrev)
  const prevFull = summarize(previous)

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

  const months = Array.from({ length: 6 }, (_, i) => addMonthKey(month, i - 5))
  const cashflow = months.map((key) => {
    const s = summarize(history.filter((t) => t.date.startsWith(key)))
    return { key, income: s.income, expense: s.expense, rate: s.savingsRate === null ? null : Math.round(s.savingsRate) }
  })

  const daily = dailyExpenses(current, month)
  const elapsedDays = Math.max(1, Math.min(dayCut, daily.length))
  const avgDaily = cur.expense / elapsedDays
  const maxDay = daily.reduce((best, v, i) => (v > daily[best] ? i : best), 0)

  const curCats = totalsByCategory(current)
  const prevCats = totalsByCategory(comparablePrev)
  const slices: Slice[] = [...curCats.entries()].map(([id, value]) => {
    const c = id === UNCATEGORIZED ? undefined : categoryMap.get(id)
    return { key: id, name: c?.name ?? 'Uncategorized', value, color: c?.color ?? 'slate' }
  })
  const sortedSlices = [...slices].sort((a, b) => b.value - a.value)

  const byMethod = totalsBy(current, (t) => t.paymentMethodId)
  const methodRows = [...byMethod.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id, value]) => {
      const m = paymentMethodMap.get(id)
      const Icon = m ? PAYMENT_METHOD_ICONS[m.kind] : PAYMENT_METHOD_ICONS.other
      return { key: id, label: m?.name ?? 'Unknown', value, icon: <Icon className="size-4 text-muted-foreground" /> }
    })

  const incomeByCat = totalsByCategory(current, 'income')
  const incomeRows = [...incomeByCat.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id, value]) => {
      const c = categoryMap.get(id)
      return { key: id, label: c?.name ?? 'Other income', value, icon: <IconBadge icon={getIcon(c?.icon)} color={c?.color ?? 'slate'} size="xs" /> }
    })

  const weekday = expensesByWeekday(current)
  const peak = Math.max(...weekday)
  const topExpenses = current
    .filter((t) => t.type === 'expense')
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5)

  if (current.length === 0 && previous.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={ChartPie}
          title={`No activity in ${formatMonth(month)}`}
          description="Insights and charts are generated from your transactions. Add a few to see your patterns."
        />
      </Card>
    )
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
      {/* Monthly summary */}
      <Card className="lg:col-span-2">
        <CardHeader>
          <div>
            <CardTitle>{formatMonth(month)}</CardTitle>
            <CardDescription>
              {isCurrent ? `Month to date · compared with the same ${dayCut} days of ${formatMonth(prevKey, 'long', false)}` : `Compared with ${formatMonth(prevKey)}`}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-x-4 gap-y-5 lg:grid-cols-4">
          <SummaryStat label="Income" value={money.format(cur.income)} delta={<Delta value={change(cur.income, prev.income)} />} />
          <SummaryStat label="Expenses" value={money.format(cur.expense)} delta={<Delta value={change(cur.expense, prev.expense)} goodWhen="down" />} />
          <SummaryStat
            label="Net savings"
            value={money.format(cur.net)}
            valueClass={cur.net >= 0 ? 'text-income' : 'text-expense'}
            delta={
              <span className="text-[12px] text-muted-foreground">
                {cur.savingsRate === null ? 'No income yet' : `${Math.round(cur.savingsRate)}% savings rate`}
                {prevFull.savingsRate !== null && ` · ${Math.round(prevFull.savingsRate)}% last month`}
              </span>
            }
          />
          <SummaryStat
            label="Avg. per day"
            value={money.format(avgDaily)}
            delta={
              <span className="text-[12px] text-muted-foreground">
                over {elapsedDays} days · {cur.count} transactions
              </span>
            }
          />
        </CardContent>
      </Card>

      {/* Insights */}
      <Card className="lg:row-span-2">
        <CardHeader className="pb-0">
          <CardTitle>What stands out</CardTitle>
        </CardHeader>
        <CardContent className="divide-y pt-1">
          {insights.length ? (
            (allInsights ? insights : insights.slice(0, INSIGHTS_PREVIEW)).map((i) => <InsightItem key={i.id} insight={i} />)
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">Not enough data for insights yet.</p>
          )}
          {insights.length > INSIGHTS_PREVIEW && (
            <div className="pt-2">
              <Button variant="ghost" size="sm" className="-ml-2 text-primary" aria-expanded={allInsights} onClick={() => setAllInsights((v) => !v)}>
                {allInsights ? 'Show fewer' : `Show ${insights.length - INSIGHTS_PREVIEW} more`}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="lg:row-span-2">
        <CardHeader className="flex-wrap">
          <div>
            <CardTitle>{flowMode === 'cashflow' ? 'Cash flow' : 'Savings rate'}</CardTitle>
            <CardDescription>{flowMode === 'cashflow' ? 'Income and expenses, last 6 months' : 'Share of income kept, last 6 months'}</CardDescription>
          </div>
          <Segmented
            size="sm"
            className="w-auto"
            aria-label="Cash flow view"
            value={flowMode}
            onValueChange={setFlowMode}
            options={[
              { value: 'cashflow', label: 'Amounts' },
              { value: 'rate', label: 'Rate' },
            ]}
          />
        </CardHeader>
        <CardContent>{flowMode === 'cashflow' ? <CashflowChart data={cashflow} /> : <SavingsRateChart data={cashflow} className="h-56" />}</CardContent>
      </Card>

      {/* Categories */}
      <Card className="lg:col-span-2">
        <CardHeader>
          <div>
            <CardTitle>Spending by category</CardTitle>
            <CardDescription>Change is against {isCurrent ? 'the same period' : formatMonth(prevKey, 'long', false)}</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {cur.expense > 0 ? (
            <div className="grid items-start gap-6 md:grid-cols-[220px_1fr]">
              <CategoryDonut slices={foldSlices(slices, 5)} centerLabel="Total" centerValue={money.compact(cur.expense)} className="mx-auto" />
              <ul className="grid gap-1">
                {sortedSlices.map((s) => {
                  const c = categoryMap.get(s.key)
                  const share = (s.value / cur.expense) * 100
                  return (
                    <li key={s.key} className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1 rounded-xl px-1 py-2">
                      <IconBadge icon={getIcon(c?.icon)} color={s.color} size="sm" className="row-span-2" />
                      <div className="flex min-w-0 items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium">{s.name}</span>
                        <Delta value={change(s.value, prevCats.get(s.key) ?? 0)} goodWhen="down" className="text-[11.5px]" />
                      </div>
                      <span className="row-span-2 text-right text-sm font-semibold tabular-nums">
                        {money.format(s.value)}
                        <span className="block text-[11.5px] font-normal text-muted-foreground">{Math.round(share)}%</span>
                      </span>
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full" style={{ width: `${share}%`, background: COLOR_VAR[s.color] }} />
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">No expenses this month.</p>
          )}
        </CardContent>
      </Card>

      {/* Trend */}
      <Card>
        <CardHeader className="flex-wrap">
          <div>
            <CardTitle>Spending trend</CardTitle>
            <CardDescription>
              Avg {money.format(avgDaily)}/day
              {daily[maxDay] > 0 && ` · peak ${money.format(daily[maxDay])} on ${formatDate(`${month}-${String(maxDay + 1).padStart(2, '0')}`, { day: 'numeric', month: 'short' })}`}
            </CardDescription>
          </div>
          <Segmented
            size="sm"
            className="w-auto"
            value={trendMode}
            onValueChange={setTrendMode}
            options={[
              { value: 'daily', label: 'Daily' },
              { value: 'weekly', label: 'Weekly' },
              { value: 'pace', label: 'Pace' },
            ]}
          />
        </CardHeader>
        <CardContent>
          <SpendingTrendChart monthKey={month} current={current} previous={previous} today={today} mode={trendMode} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>By day of week</CardTitle>
            <CardDescription>Where your spending clusters</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <ColumnsChart
            seriesLabel="Spent"
            data={WEEKDAYS.map((label, i) => ({ label, value: weekday[i], highlight: peak > 0 ? weekday[i] === peak : undefined }))}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Payment methods</CardTitle>
        </CardHeader>
        <CardContent>
          {methodRows.length ? (
            <RankedBars rows={methodRows} total={cur.expense} />
          ) : (
            <p className="py-4 text-center text-sm text-muted-foreground">No expenses this month.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Income sources</CardTitle>
        </CardHeader>
        <CardContent>
          {incomeRows.length ? (
            <RankedBars rows={incomeRows} total={cur.income} />
          ) : (
            <p className="py-4 text-center text-sm text-muted-foreground">No income recorded this month.</p>
          )}
        </CardContent>
      </Card>

      <div className="lg:col-span-2">
        <SectionTitle title="Largest expenses" />
        <Card className="p-1.5">
          {topExpenses.length ? (
            topExpenses.map((t) => <TransactionRow key={t.id} tx={t} showDate />)
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">No expenses this month.</p>
          )}
        </Card>
      </div>
    </div>
  )
}

function SummaryStat({
  label,
  value,
  delta,
  valueClass,
}: {
  label: string
  value: string
  delta: React.ReactNode
  valueClass?: string
}) {
  return (
    <div className="min-w-0">
      <p className="text-[12.5px] text-muted-foreground">{label}</p>
      <p className={cn('mt-0.5 truncate text-lg font-semibold tracking-tight', valueClass)}>{value}</p>
      <div className="mt-0.5">{delta}</div>
    </div>
  )
}
