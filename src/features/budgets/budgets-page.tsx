import * as React from 'react'
import { getRouteApi, useNavigate } from '@tanstack/react-router'
import { Plus, Target, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { submitHandler, useAppForm } from '@/components/form/form'
import { amountString } from '@/components/form/validators'
import { EmptyState, MonthSwitcher, Page, PageHeader, SectionTitle } from '@/components/shared/page'
import { IconBadge } from '@/components/shared/icon-badge'
import { getIcon } from '@/components/shared/icons'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress, Skeleton } from '@/components/ui/misc'
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import type { Budget } from '@/db/schema'
import { useBudgets, useTransactionsBetween } from '@/features/data/queries'
import { useRefData } from '@/features/data/ref-data'
import { useToday } from '@/features/data/use-today'
import { totalsByCategory, UNCATEGORIZED } from '@/features/insights/stats'
import { addMonthKey, currentMonthKey, daysInMonthKey, formatMonth, monthStart } from '@/lib/dates'
import { runAction } from '@/lib/report-error'
import { amountToInput, cn, parseAmount, pluralize, round2, sumBy } from '@/lib/utils'
import { deleteBudget, saveBudget } from './api'
import { budgetTotals, categoryBudgetRows } from './progress'

const route = getRouteApi('/plans/budgets')
const OVERALL = '__overall__'

export function BudgetsPage() {
  const search = route.useSearch()
  const navigate = useNavigate()
  const month = search.month ?? currentMonthKey()
  const setMonth = (m: string) => void navigate({ to: '/plans/budgets', search: m === currentMonthKey() ? {} : { month: m }, replace: true })
  const today = useToday()
  const budgets = useBudgets()
  // Current month plus the three before it (for suggestions).
  const txs = useTransactionsBetween(monthStart(addMonthKey(month, -3)), monthStart(addMonthKey(month, 1)))
  const { money, categoryMap, categories } = useRefData()
  const [editor, setEditor] = React.useState<{ open: boolean; budget?: Budget; categoryId?: string; key: number }>({ open: false, key: 0 })
  const openEditor = (budget?: Budget, categoryId?: string) => setEditor((s) => ({ open: true, budget, categoryId, key: s.key + 1 }))

  const header = (
    <PageHeader
      title="Budgets"
      subtitle="Plans"
      back="/plans"
      actions={
        <Button size="sm" onClick={() => openEditor()}>
          <Plus /> Add
        </Button>
      }
    />
  )

  if (!budgets || !txs) {
    return (
      <Page>
        {header}
        <Skeleton className="h-64 rounded-2xl" />
      </Page>
    )
  }

  const current = txs.filter((t) => t.date.startsWith(month))
  const history = txs.filter((t) => !t.date.startsWith(month))
  const spentByCat = totalsByCategory(current)
  const historyByCat = totalsByCategory(history)
  const avgOf = (categoryId: string | null) =>
    round2((categoryId ? (historyByCat.get(categoryId) ?? 0) : sumBy(history.filter((t) => t.type === 'expense'), (t) => t.amount)) / 3)

  const isCurrent = today.startsWith(month)
  const dim = daysInMonthKey(month)
  const dayOfMonth = isCurrent ? Number(today.slice(8, 10)) : dim
  const daysLeft = dim - dayOfMonth + 1

  const overall = budgets.find((b) => b.categoryId === null)
  const categoryBudgets = categoryBudgetRows(budgets, current, categoryMap)
  const budgetedIds = new Set(budgets.map((b) => b.categoryId))
  const unbudgeted = [...spentByCat.entries()]
    .filter(([id]) => id !== UNCATEGORIZED && !budgetedIds.has(id))
    .sort((a, b) => b[1] - a[1])

  const totals = budgetTotals(budgets, current)
  const limit = totals?.limit ?? 0
  const spentAgainst = totals?.spent ?? 0
  const projected = isCurrent && dayOfMonth >= 3 ? (spentAgainst / dayOfMonth) * dim : null

  return (
    <Page>
      {header}
      <MonthSwitcher value={month} onChange={setMonth} className="mb-4 w-fit" />

      {budgets.length === 0 ? (
        <Card>
          <EmptyState
            icon={Target}
            title="Plan your monthly spending"
            description="Set an overall monthly limit, or budgets for categories like dining, groceries and shopping."
            action={
              <Button onClick={() => openEditor(undefined, OVERALL)}>
                <Plus /> Set a monthly budget
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1fr_1fr] lg:items-start">
          <Card className="p-5 lg:col-span-2">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[12.5px] text-muted-foreground">
                  {overall ? 'Overall budget' : 'Total of category budgets'} · {formatMonth(month, 'short')}
                </p>
                <p className="mt-1 text-3xl font-semibold tracking-tight">
                  {spentAgainst > limit ? `${money.format(spentAgainst - limit)} over` : `${money.format(limit - spentAgainst)} left`}
                </p>
                <p className="text-[13px] text-muted-foreground">
                  {money.format(spentAgainst)} spent of {money.format(limit)}
                </p>
              </div>
              <div className="flex gap-6 text-right">
                {isCurrent && limit > spentAgainst && (
                  <div>
                    <p className="text-[12px] text-muted-foreground">Daily allowance</p>
                    <p className="font-semibold">{money.format((limit - spentAgainst) / daysLeft)}</p>
                    <p className="text-[12px] text-muted-foreground">for {pluralize(daysLeft, 'day')}</p>
                  </div>
                )}
                {projected !== null && (
                  <div>
                    <p className="text-[12px] text-muted-foreground">Projected</p>
                    <p className={cn('font-semibold', projected > limit ? 'text-expense' : 'text-income')}>{money.format(projected)}</p>
                    <p className="text-[12px] text-muted-foreground">by month end</p>
                  </div>
                )}
              </div>
            </div>
            <Progress value={totals?.pct ?? 0} tone="auto" className="mt-4 h-3" />
            {overall ? (
              <button type="button" onClick={() => openEditor(overall)} className="mt-3 text-[13px] font-medium text-primary hover:underline">
                Edit overall budget
              </button>
            ) : (
              <button type="button" onClick={() => openEditor(undefined, OVERALL)} className="mt-3 text-[13px] font-medium text-primary hover:underline">
                Set an overall monthly limit
              </button>
            )}
          </Card>

          <section>
            <SectionTitle title="Category budgets" />
            <Card className="p-1.5">
              {categoryBudgets.length ? (
                categoryBudgets.map(({ budget: b, spent, category: cat, pct }) => {
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => openEditor(b)}
                      className="grid w-full grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 rounded-xl px-2 py-3 text-left transition-colors hover:bg-accent/60"
                    >
                      <IconBadge icon={getIcon(cat?.icon)} color={cat?.color ?? 'slate'} size="sm" className="row-span-2" />
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-[15px] font-medium">{cat?.name ?? 'Category'}</span>
                        <span className="shrink-0 text-[13px] tabular-nums">
                          <span className="font-semibold">{money.format(spent)}</span>
                          <span className="text-muted-foreground"> / {money.format(b.amount)}</span>
                        </span>
                      </div>
                      <div>
                        <Progress value={pct} tone="auto" className="h-1.5" />
                        <p className={cn('mt-1 text-[12px]', pct >= 100 ? 'text-expense' : pct >= 80 ? 'text-warning' : 'text-muted-foreground')}>
                          {pct >= 100 ? `${money.format(spent - b.amount)} over budget` : `${money.format(b.amount - spent)} left · ${Math.round(pct)}% used`}
                        </p>
                      </div>
                    </button>
                  )
                })
              ) : (
                <p className="px-4 py-8 text-center text-sm text-muted-foreground">No category budgets yet.</p>
              )}
            </Card>
          </section>

          <section>
            <SectionTitle title="Unbudgeted spending" />
            <Card className="p-1.5">
              {unbudgeted.length ? (
                unbudgeted.map(([id, value]) => {
                  const cat = categoryMap.get(id)
                  return (
                    <div key={id} className="flex items-center gap-3 rounded-xl px-2 py-2.5">
                      <IconBadge icon={getIcon(cat?.icon)} color={cat?.color ?? 'slate'} size="sm" />
                      <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{cat?.name ?? 'Category'}</span>
                      <span className="text-sm font-semibold tabular-nums">{money.format(value)}</span>
                      <Button size="sm" variant="soft" onClick={() => openEditor(undefined, id)}>
                        Set limit
                      </Button>
                    </div>
                  )
                })
              ) : (
                <p className="px-4 py-8 text-center text-sm text-muted-foreground">All spending this month is covered by a budget.</p>
              )}
            </Card>
          </section>
        </div>
      )}

      <Sheet open={editor.open} onOpenChange={(o) => setEditor((s) => ({ ...s, open: o }))}>
        <SheetContent aria-describedby={undefined}>
          <BudgetForm
            key={editor.key}
            budget={editor.budget}
            initialCategoryId={editor.categoryId}
            budgets={budgets}
            categories={categories.filter((c) => c.kind === 'expense' && !c.archived)}
            suggestion={avgOf}
            onDone={() => setEditor((s) => ({ ...s, open: false }))}
          />
        </SheetContent>
      </Sheet>
    </Page>
  )
}

const schema = z.object({ categoryId: z.string().min(1, 'Choose what this budget covers'), amount: amountString('Enter a monthly limit') })

function BudgetForm({
  budget,
  initialCategoryId,
  budgets,
  categories,
  suggestion,
  onDone,
}: {
  budget?: Budget
  initialCategoryId?: string
  budgets: Budget[]
  categories: ReturnType<typeof useRefData>['categories']
  suggestion: (categoryId: string | null) => number
  onDone: () => void
}) {
  const { money } = useRefData()
  const form = useAppForm({
    defaultValues: {
      categoryId: budget ? (budget.categoryId ?? OVERALL) : (initialCategoryId ?? ''),
      amount: amountToInput(budget?.amount),
    },
    validators: { onChange: schema },
    onSubmit: async ({ value }) => {
      await saveBudget({ categoryId: value.categoryId === OVERALL ? null : value.categoryId, amount: parseAmount(value.amount) }, budget?.id)
      toast.success(budget ? 'Budget updated' : 'Budget set')
      onDone()
    },
  })
  const taken = new Set(budgets.filter((b) => b.id !== budget?.id).map((b) => b.categoryId ?? OVERALL))
  const options = [
    { value: OVERALL, label: 'Overall (all spending)' },
    ...categories.filter((c) => !taken.has(c.id)).map((c) => ({ value: c.id, label: c.name })),
  ].filter((o) => o.value !== OVERALL || !taken.has(OVERALL))

  return (
    <form onSubmit={submitHandler(form)} className="flex min-h-0 flex-1 flex-col" noValidate>
      <SheetHeader>
        <SheetTitle>{budget ? 'Edit budget' : 'New monthly budget'}</SheetTitle>
      </SheetHeader>
      <SheetBody className="grid gap-4">
        <form.AppField name="categoryId">{(field) => <field.SelectField label="Budget for" options={options} placeholder="Choose" />}</form.AppField>
        <form.Subscribe selector={(s) => s.values.categoryId}>
          {(categoryId) => {
            const avg = categoryId ? suggestion(categoryId === OVERALL ? null : categoryId) : 0
            return (
              <form.AppField name="amount">
                {(field) => (
                  <div className="grid gap-2">
                    <field.AmountField label="Monthly limit" autoFocus />
                    {avg > 0 && (
                      <button
                        type="button"
                        className="w-fit rounded-lg bg-primary-soft px-2.5 py-1.5 text-[12.5px] font-medium text-primary"
                        onClick={() => field.handleChange(String(Math.ceil(avg / 100) * 100))}
                      >
                        Use 3-month average: {money.format(Math.ceil(avg / 100) * 100)}
                      </button>
                    )}
                  </div>
                )}
              </form.AppField>
            )
          }}
        </form.Subscribe>
      </SheetBody>
      <SheetFooter>
        {budget && (
          <Button
            variant="destructive-soft"
            size="icon-lg"
            aria-label="Delete budget"
            onClick={() =>
              runAction(async () => {
                await deleteBudget(budget.id)
                onDone()
                toast('Budget removed', {
                  action: {
                    label: 'Undo',
                    onClick: () => runAction(() => saveBudget({ categoryId: budget.categoryId, amount: budget.amount })),
                  },
                })
              })
            }
          >
            <Trash2 />
          </Button>
        )}
        <form.AppForm>
          <form.SubmitButton size="lg">{budget ? 'Save' : 'Set budget'}</form.SubmitButton>
        </form.AppForm>
      </SheetFooter>
    </form>
  )
}
