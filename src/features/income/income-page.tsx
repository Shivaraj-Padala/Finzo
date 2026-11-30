import * as React from 'react'
import { getRouteApi, useNavigate } from '@tanstack/react-router'
import { CircleCheck, Clock, Plus, Wallet } from 'lucide-react'
import { EmptyState, MonthSwitcher, Page, PageHeader, SectionTitle } from '@/components/shared/page'
import { IconBadge } from '@/components/shared/icon-badge'
import { getIcon } from '@/components/shared/icons'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Disclosure } from '@/components/ui/disclosure'
import { Badge, Progress, Skeleton } from '@/components/ui/misc'
import type { Occurrence, Recurring } from '@/db/schema'
import { useTransactionsBetween } from '@/features/data/queries'
import { useRefData } from '@/features/data/ref-data'
import { ColumnsChart, RankedBars } from '@/features/insights/charts'
import { totalsByCategory } from '@/features/insights/stats'
import { DateTile } from '@/features/plans/commitment-row'
import { usePaymentActions } from '@/features/plans/payment-sheet'
import { usePlans, type PlansData } from '@/features/plans/use-plans'
import { RecurringDetailSheet, RecurringRow } from '@/features/recurring/recurring-components'
import { useRecurringEditor } from '@/features/recurring/recurring-form'
import { dueDatesBetween, monthlyEquivalent } from '@/features/recurring/schedule'
import { useTransactionSheet } from '@/features/transactions/transaction-sheet'
import { addMonthKey, currentMonthKey, formatDate, formatDueIn, formatMonth, monthEnd, monthStart } from '@/lib/dates'
import { cn, percent, round2, sumBy } from '@/lib/utils'

const route = getRouteApi('/plans/income')

interface ExpectedEntry {
  item: Recurring
  dueDate: string
  status: 'received' | 'skipped' | 'pending' | 'upcoming'
  amount: number
  occurrence?: Occurrence
}

function expectedFor(month: string, items: readonly Recurring[], bySource: Map<string, Occurrence[]>, today: string): ExpectedEntry[] {
  const out: ExpectedEntry[] = []
  for (const item of items) {
    const occ = bySource.get(item.id) ?? []
    for (const due of dueDatesBetween(item, monthStart(month), monthEnd(month))) {
      const o = occ.find((x) => x.kind === 'scheduled' && x.dueDate === due)
      if (o?.status === 'paid') out.push({ item, dueDate: due, status: 'received', amount: o.amount, occurrence: o })
      else if (o?.status === 'skipped') out.push({ item, dueDate: due, status: 'skipped', amount: 0, occurrence: o })
      else out.push({ item, dueDate: due, status: due <= today ? 'pending' : 'upcoming', amount: item.amount })
    }
  }
  return out.sort((a, b) => a.dueDate.localeCompare(b.dueDate))
}

export function IncomePage() {
  const search = route.useSearch()
  const navigate = useNavigate()
  const month = search.month ?? currentMonthKey()
  const setMonth = (m: string) => void navigate({ to: '/plans/income', search: m === currentMonthKey() ? {} : { month: m }, replace: true })
  const plans = usePlans(60)
  const history = useTransactionsBetween(monthStart(addMonthKey(month, -5)), monthStart(addMonthKey(month, 1)))
  const editor = useRecurringEditor()

  return (
    <Page>
      <PageHeader
        title="Income"
        subtitle="Plans"
        back="/plans"
        actions={
          <Button size="sm" onClick={() => editor.open('income')}>
            <Plus /> Add
          </Button>
        }
      />
      <MonthSwitcher value={month} onChange={setMonth} max={null} className="mb-4 w-fit" />
      {!plans || !history ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : (
        <IncomeContent month={month} plans={plans} history={history} onEdit={(item) => editor.open('income', item)} onAdd={() => editor.open('income')} />
      )}
      {editor.element}
    </Page>
  )
}

function IncomeContent({
  month,
  plans,
  history,
  onEdit,
  onAdd,
}: {
  month: string
  plans: PlansData
  history: NonNullable<ReturnType<typeof useTransactionsBetween>>
  onEdit: (item: Recurring) => void
  onAdd: () => void
}) {
  const { money, categoryMap } = useRefData()
  const { settle } = usePaymentActions()
  const { openTransaction } = useTransactionSheet()
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const [detailOpen, setDetailOpen] = React.useState(false)
  const today = plans.today

  const sources = plans.recurring.filter((r) => r.kind === 'income')
  const entries = expectedFor(month, sources, plans.occurrencesBySource, today)
  const expectedTotal = sumBy(entries.filter((e) => e.status !== 'skipped'), (e) => (e.status === 'received' ? e.amount : e.item.amount))
  const receivedScheduled = sumBy(entries.filter((e) => e.status === 'received'), (e) => e.amount)
  const stillExpected = sumBy(entries.filter((e) => e.status === 'pending' || e.status === 'upcoming'), (e) => e.amount)

  const monthTx = history.filter((t) => t.date.startsWith(month))
  const actualIncome = sumBy(monthTx.filter((t) => t.type === 'income'), (t) => t.amount)
  const otherIncome = round2(actualIncome - receivedScheduled)

  const byCat = totalsByCategory(monthTx, 'income')
  const rows = [...byCat.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id, value]) => {
      const c = categoryMap.get(id)
      return { key: id, label: c?.name ?? 'Other income', value, icon: <IconBadge icon={getIcon(c?.icon)} color={c?.color ?? 'slate'} size="xs" /> }
    })

  const months = Array.from({ length: 6 }, (_, i) => addMonthKey(month, i - 5))
  const trend = months.map((m) => {
    const actual = sumBy(history.filter((t) => t.type === 'income' && t.date.startsWith(m)), (t) => t.amount)
    const exp = sumBy(
      expectedFor(m, sources, plans.occurrencesBySource, today).filter((e) => e.status !== 'skipped'),
      (e) => (e.status === 'received' ? e.amount : e.item.amount),
    )
    return { m, actual, expected: exp }
  })

  const selected = sources.find((s) => s.id === selectedId) ?? null
  const commitmentFor = (e: ExpectedEntry) => plans.commitments.find((c) => c.key === `recurring:${e.item.id}:${e.dueDate}`)

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
      <Card className="lg:col-span-2">
        <CardContent className="grid grid-cols-1 gap-4 pt-5 sm:grid-cols-3">
          <div>
            <p className="text-[12.5px] text-muted-foreground">Received in {formatMonth(month, 'long', false)}</p>
            <p className="text-3xl font-semibold tracking-tight text-income">{money.format(actualIncome)}</p>
            {otherIncome > 0 && <p className="text-[12.5px] text-muted-foreground">incl. {money.format(otherIncome)} unscheduled</p>}
          </div>
          <div>
            <p className="text-[12.5px] text-muted-foreground">Expected from schedules</p>
            <p className="text-3xl font-semibold tracking-tight">{money.format(expectedTotal)}</p>
            <p className="text-[12.5px] text-muted-foreground">{money.format(stillExpected)} still to come</p>
          </div>
          <div className="self-end">
            <div className="mb-1.5 flex justify-between text-[12.5px]">
              <span className="text-muted-foreground">Actual vs expected</span>
              <span className="font-semibold tabular-nums">{Math.round(percent(receivedScheduled, expectedTotal))}%</span>
            </div>
            <Progress value={percent(receivedScheduled, expectedTotal)} tone="income" className="h-2.5" />
          </div>
        </CardContent>
      </Card>

      <section>
        <SectionTitle
          title={`Expected in ${formatMonth(month, 'short')}`}
          action={
            <Button size="sm" variant="ghost" className="text-primary" onClick={() => openTransaction({ type: 'income' })}>
              <Plus /> One-off income
            </Button>
          }
        />
        <Card className="p-1.5">
          {entries.length ? (
            entries.map((e) => {
              const c = commitmentFor(e)
              return (
                <div key={`${e.item.id}-${e.dueDate}`} className="flex items-center gap-3 rounded-xl px-2 py-2.5">
                  <DateTile date={e.dueDate} tone={e.status === 'pending' ? 'warning' : 'default'} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-medium">{e.item.name}</p>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      {e.status === 'received' && (
                        <Badge variant="income">
                          <CircleCheck /> Received{e.occurrence?.paidDate ? ` ${formatDate(e.occurrence.paidDate, { day: 'numeric', month: 'short' })}` : ''}
                        </Badge>
                      )}
                      {e.status === 'skipped' && <Badge variant="muted">Not received</Badge>}
                      {e.status === 'pending' && (
                        <Badge variant="warning">
                          <Clock /> Awaiting confirmation
                        </Badge>
                      )}
                      {e.status === 'upcoming' && <Badge variant="muted">{formatDueIn(e.dueDate, today).replace('Due', 'Expected')}</Badge>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className={cn('text-[15px] font-semibold tabular-nums', e.status === 'received' && 'text-income', e.status === 'skipped' && 'text-muted-foreground line-through')}>
                      {e.item.isVariable && e.status !== 'received' && '~'}
                      {money.format(e.status === 'skipped' ? e.item.amount : e.amount)}
                    </span>
                    {(e.status === 'pending' || e.status === 'upcoming') && c && (
                      <Button size="sm" variant={e.status === 'pending' ? 'income' : 'outline'} onClick={() => settle(c)}>
                        Received
                      </Button>
                    )}
                  </div>
                </div>
              )
            })
          ) : (
            <EmptyState
              compact
              icon={Wallet}
              title="No expected income"
              description="Add your salary or other regular income to see expected entries each month."
              action={
                <Button size="sm" onClick={onAdd}>
                  <Plus /> Add recurring income
                </Button>
              }
            />
          )}
        </Card>
        <p className="mt-2 px-1 text-[12px] text-muted-foreground">
          Expected income is never recorded automatically — confirm it when the money actually arrives.
        </p>
      </section>

      <section>
        <SectionTitle title="Income sources" />
        <Card className="p-1.5">
          {sources.length ? (
            sources.map((s) => (
              <RecurringRow
                key={s.id}
                item={s}
                state={plans.recurringStates.get(s.id)!}
                onOpen={() => {
                  setSelectedId(s.id)
                  setDetailOpen(true)
                }}
              />
            ))
          ) : (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">No recurring income yet.</p>
          )}
          {sources.length > 0 && (
            <div className="flex justify-between border-t px-3 pt-2.5 pb-1.5 text-sm">
              <span className="text-muted-foreground">Monthly recurring income</span>
              <span className="font-semibold text-income">{money.format(sumBy(sources.filter((s) => plans.recurringStates.get(s.id)?.lifecycle === 'active'), monthlyEquivalent))}</span>
            </div>
          )}
        </Card>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Income by source</CardTitle>
        </CardHeader>
        <CardContent>
          {rows.length ? <RankedBars rows={rows} total={actualIncome} /> : <p className="py-4 text-center text-sm text-muted-foreground">No income recorded in this month.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Monthly income</CardTitle>
            <CardDescription>Received vs expected, last 6 months</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <ColumnsChart seriesLabel="Received" data={trend.map((t) => ({ label: formatMonth(t.m, 'short', false), value: t.actual, highlight: t.m === month ? true : false }))} />
          <Disclosure summary="Show as table" className="mt-3 border-0" contentClassName="px-1 pt-0 pb-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[12px] text-muted-foreground">
                  <th className="py-1.5 text-left font-medium">Month</th>
                  <th className="py-1.5 text-right font-medium">Expected</th>
                  <th className="py-1.5 text-right font-medium">Received</th>
                </tr>
              </thead>
              <tbody>
                {[...trend].reverse().map((t) => (
                  <tr key={t.m} className="border-t">
                    <td className="py-2">{formatMonth(t.m, 'short')}</td>
                    <td className="py-2 text-right text-muted-foreground tabular-nums">{money.format(t.expected)}</td>
                    <td className="py-2 text-right font-semibold tabular-nums">{money.format(t.actual)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Disclosure>
        </CardContent>
      </Card>

      <RecurringDetailSheet
        item={selected}
        state={selected ? plans.recurringStates.get(selected.id) : undefined}
        occurrences={selected ? (plans.occurrencesBySource.get(selected.id) ?? []) : []}
        commitments={plans.commitments}
        open={detailOpen && !!selected}
        onOpenChange={setDetailOpen}
        onEdit={onEdit}
      />
    </div>
  )
}
