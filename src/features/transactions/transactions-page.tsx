import * as React from 'react'
import { getRouteApi, useNavigate } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight, ListFilter, ReceiptText, Search, SearchX, X } from 'lucide-react'
import { EmptyState, MonthSwitcher, Page, PageHeader } from '@/components/shared/page'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge, Label } from '@/components/ui/misc'
import { Segmented } from '@/components/ui/segmented'
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import type { Transaction } from '@/db/schema'
import { useTransactionsBetween } from '@/features/data/queries'
import { useRefData } from '@/features/data/ref-data'
import { summarize } from '@/features/insights/stats'
import { addDays, currentMonthKey, formatDate, formatMonth, monthBounds } from '@/lib/dates'
import { cn, groupBy } from '@/lib/utils'
import type { TransactionsSearch } from './search'
import { GroupedTransactionList, TransactionListSkeleton, TransactionRow } from './transaction-row'
import { useTransactionSheet } from './transaction-sheet'

const route = getRouteApi('/transactions')
const PAGE_SIZE = 120

function rangeFor(search: TransactionsSearch): { from: string; to: string; label: string } {
  const period = search.period ?? 'month'
  if (period === 'all') return { from: '0000', to: '9999', label: 'All time' }
  if (period === 'year') {
    const y = search.year ?? currentMonthKey().slice(0, 4)
    return { from: `${y}-01-01`, to: `${Number(y) + 1}-01-01`, label: y }
  }
  if (period === 'custom') {
    const from = search.from ?? addDays(currentMonthKey() + '-01', 0)
    const to = search.to ?? addDays(from, 30)
    return { from, to: addDays(to, 1), label: `${formatDate(from)} – ${formatDate(to)}` }
  }
  const m = search.month ?? currentMonthKey()
  return { ...monthBounds(m), label: formatMonth(m) }
}

export function TransactionsPage() {
  const search = route.useSearch()
  const navigate = useNavigate({ from: '/transactions' })
  const { categoryMap, accountMap, paymentMethodMap, money } = useRefData()
  const { openTransaction } = useTransactionSheet()
  const [filtersOpen, setFiltersOpen] = React.useState(false)
  const [limit, setLimit] = React.useState(PAGE_SIZE)
  const [query, setQuery] = React.useState(search.q ?? '')
  const [syncedQ, setSyncedQ] = React.useState(search.q)
  const deferredQuery = React.useDeferredValue(query)
  const debounce = React.useRef<number | undefined>(undefined)

  // When ?q= changes from outside (nav link, back button), the URL wins over the search box.
  if (search.q !== syncedQ) {
    setSyncedQ(search.q)
    setQuery(search.q ?? '')
  }

  const update = React.useCallback(
    (patch: Partial<TransactionsSearch>) => {
      setLimit(PAGE_SIZE)
      void navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true })
    },
    [navigate],
  )

  // Mirror typing into ?q= (debounced) so searches survive navigation and are shareable.
  const onQueryChange = (value: string) => {
    setQuery(value)
    window.clearTimeout(debounce.current)
    debounce.current = window.setTimeout(() => update({ q: value || undefined }), 300)
  }
  React.useEffect(() => () => window.clearTimeout(debounce.current), [])

  const range = rangeFor(search)
  const txs = useTransactionsBetween(range.from, range.to)
  const period = search.period ?? 'month'

  const q = deferredQuery.trim().toLowerCase()
  const filtered = (txs ?? []).filter((t) => {
    if (search.type && t.type !== search.type) return false
    if (search.category && t.categoryId !== search.category) return false
    if (search.account && t.accountId !== search.account && t.toAccountId !== search.account) return false
    if (search.method && t.paymentMethodId !== search.method) return false
    if (search.tag && !t.tags.includes(search.tag)) return false
    if (!q) return true
    const hay = [
      t.title,
      t.notes,
      t.tags.join(' '),
      t.categoryId ? categoryMap.get(t.categoryId)?.name : '',
      t.accountId ? accountMap.get(t.accountId)?.name : '',
      t.paymentMethodId ? paymentMethodMap.get(t.paymentMethodId)?.name : '',
      String(t.amount),
    ]
      .join(' ')
      .toLowerCase()
    return hay.includes(q)
  })

  const sort = search.sort ?? 'newest'
  const sorted = [...filtered].sort((a, b) => {
    switch (sort) {
      case 'oldest':
        return a.date.localeCompare(b.date)
      case 'highest':
        return b.amount - a.amount
      case 'lowest':
        return a.amount - b.amount
      default:
        return b.date.localeCompare(a.date)
    }
  })
  const visible = sorted.slice(0, limit)
  const summary = summarize(filtered)

  const activeFilters: { key: keyof TransactionsSearch; label: string }[] = []
  if (search.type) activeFilters.push({ key: 'type', label: search.type[0].toUpperCase() + search.type.slice(1) })
  if (search.category) activeFilters.push({ key: 'category', label: categoryMap.get(search.category)?.name ?? 'Category' })
  if (search.account) activeFilters.push({ key: 'account', label: accountMap.get(search.account)?.name ?? 'Account' })
  if (search.method) activeFilters.push({ key: 'method', label: paymentMethodMap.get(search.method)?.name ?? 'Method' })
  if (search.tag) activeFilters.push({ key: 'tag', label: `#${search.tag}` })
  if (sort !== 'newest') activeFilters.push({ key: 'sort', label: SORT_LABELS[sort] })

  return (
    <Page>
      <PageHeader
        title="Transactions"
        subtitle={range.label}
        actions={
          <Button variant="outline" size="icon" aria-label="Filters" onClick={() => setFiltersOpen(true)} className="relative">
            <ListFilter className="size-[18px]" />
            {activeFilters.length > 0 && (
              <span className="absolute -top-1 -right-1 flex size-4.5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                {activeFilters.length}
              </span>
            )}
          </Button>
        }
      />

      <div className="grid gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search title, notes, tags, amount…"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            className="h-11 rounded-2xl pl-10"
            aria-label="Search transactions"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            size="sm"
            className="w-auto"
            aria-label="Period"
            value={period}
            onValueChange={(p) => update({ period: p === 'month' ? undefined : p })}
            options={[
              { value: 'month', label: 'Month' },
              { value: 'year', label: 'Year' },
              { value: 'all', label: 'All' },
              { value: 'custom', label: 'Custom' },
            ]}
          />
          <PeriodNavigator search={search} update={update} />
        </div>

        {activeFilters.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {activeFilters.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => update({ [f.key]: undefined })}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-primary-soft pr-2 pl-3 text-[12.5px] font-medium text-primary"
              >
                {f.label}
                <X className="size-3.5" />
              </button>
            ))}
            <button
              type="button"
              onClick={() => update({ type: undefined, category: undefined, account: undefined, method: undefined, tag: undefined, sort: undefined })}
              className="h-8 px-2 text-[12.5px] font-medium text-muted-foreground hover:text-foreground"
            >
              Clear all
            </button>
          </div>
        )}

        <Card className="grid grid-cols-3 divide-x p-0">
          <SummaryCell label="Income" value={money.format(summary.income)} className="text-income" />
          <SummaryCell label="Expenses" value={money.format(summary.expense)} />
          <SummaryCell
            label="Net"
            value={money.signed(summary.net)}
            className={summary.net >= 0 ? 'text-income' : 'text-expense'}
          />
        </Card>

        {period === 'year' && txs && txs.length > 0 && !q && activeFilters.length === 0 && (
          <YearOverview transactions={txs} onPick={(m) => update({ period: undefined, month: m })} />
        )}
      </div>

      <div className="mt-5">
        {!txs ? (
          <Card>
            <TransactionListSkeleton rows={6} />
          </Card>
        ) : filtered.length === 0 ? (
          <Card>
            {txs.length === 0 ? (
              <EmptyState
                icon={ReceiptText}
                title="No transactions in this period"
                description="Add an expense or income, or pick a different period."
                action={<Button onClick={() => openTransaction({ type: 'expense' })}>Add transaction</Button>}
              />
            ) : (
              <EmptyState icon={SearchX} title="No matches" description="Try a different search or clear some filters." />
            )}
          </Card>
        ) : (
          <>
            <p className="mb-2 px-1 text-[12.5px] text-muted-foreground">
              {filtered.length} transaction{filtered.length === 1 ? '' : 's'}
            </p>
            {sort === 'newest' || sort === 'oldest' ? (
              <GroupedTransactionList transactions={visible} />
            ) : (
              <Card className="p-1.5">
                {visible.map((t) => (
                  <TransactionRow key={t.id} tx={t} showDate />
                ))}
              </Card>
            )}
            {sorted.length > limit && (
              <div className="mt-4 flex justify-center">
                <Button variant="outline" onClick={() => setLimit((l) => l + PAGE_SIZE)}>
                  Show more ({sorted.length - limit} remaining)
                </Button>
              </div>
            )}
          </>
        )}
      </div>

      <FiltersSheet open={filtersOpen} onOpenChange={setFiltersOpen} search={search} update={update} transactions={txs ?? []} />
    </Page>
  )
}

const SORT_LABELS = { newest: 'Newest first', oldest: 'Oldest first', highest: 'Highest amount', lowest: 'Lowest amount' } as const

function SummaryCell({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className="min-w-0 px-3 py-3 text-center">
      <p className="text-[12px] text-muted-foreground">{label}</p>
      <p className={cn('truncate text-[15px] font-semibold tabular-nums sm:text-base', className)}>{value}</p>
    </div>
  )
}

function PeriodNavigator({ search, update }: { search: TransactionsSearch; update: (p: Partial<TransactionsSearch>) => void }) {
  const period = search.period ?? 'month'
  if (period === 'month') {
    return <MonthSwitcher value={search.month ?? currentMonthKey()} onChange={(month) => update({ month })} max={null} />
  }
  if (period === 'year') {
    const y = Number(search.year ?? currentMonthKey().slice(0, 4))
    return (
      <div className="flex items-center gap-0.5 rounded-xl border bg-card p-0.5 shadow-xs">
        <Button variant="ghost" size="icon-sm" aria-label="Previous year" onClick={() => update({ year: String(y - 1) })}>
          <ChevronLeft />
        </Button>
        <span className="min-w-[3.5rem] text-center text-[13px] font-semibold tabular-nums">{y}</span>
        <Button variant="ghost" size="icon-sm" aria-label="Next year" onClick={() => update({ year: String(y + 1) })}>
          <ChevronRight />
        </Button>
      </div>
    )
  }
  if (period === 'custom') {
    const r = rangeFor(search)
    return (
      <div className="flex items-center gap-1.5">
        <Input
          type="date"
          aria-label="From"
          value={search.from ?? r.from}
          onChange={(e) => e.target.value && update({ from: e.target.value })}
          className="h-9 w-[9.5rem] text-sm"
        />
        <span className="text-muted-foreground">–</span>
        <Input
          type="date"
          aria-label="To"
          value={search.to ?? addDays(r.to, -1)}
          onChange={(e) => e.target.value && update({ to: e.target.value })}
          className="h-9 w-[9.5rem] text-sm"
        />
      </div>
    )
  }
  return null
}

function YearOverview({ transactions, onPick }: { transactions: Transaction[]; onPick: (month: string) => void }) {
  const { money } = useRefData()
  const byMonth = groupBy(transactions, (t) => t.date.slice(0, 7))
  const months = [...byMonth.keys()].sort().reverse()
  return (
    <Card className="overflow-hidden p-0">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-[12px] text-muted-foreground">
            <th className="px-4 py-2.5 text-left font-medium">Month</th>
            <th className="px-2 py-2.5 text-right font-medium">Income</th>
            <th className="px-2 py-2.5 text-right font-medium">Expenses</th>
            <th className="px-4 py-2.5 text-right font-medium">Net</th>
          </tr>
        </thead>
        <tbody>
          {months.map((m) => {
            const s = summarize(byMonth.get(m) ?? [])
            return (
              <tr key={m} className="cursor-pointer border-b last:border-0 hover:bg-accent/50" onClick={() => onPick(m)}>
                <td className="px-4 py-2.5 font-medium">
                  {/* Keyboard access; mouse clicks anywhere on the row bubble to the row handler. */}
                  <button type="button" className="rounded-md text-left" aria-label={`Show ${formatMonth(m)}`}>
                    {formatMonth(m, 'short', false)}
                  </button>
                </td>
                <td className="px-2 py-2.5 text-right text-income tabular-nums">{money.compact(s.income)}</td>
                <td className="px-2 py-2.5 text-right tabular-nums">{money.compact(s.expense)}</td>
                <td className={cn('px-4 py-2.5 text-right font-semibold tabular-nums', s.net >= 0 ? 'text-income' : 'text-expense')}>
                  {money.compact(s.net)}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </Card>
  )
}

const ALL = '__all__'

function FiltersSheet({
  open,
  onOpenChange,
  search,
  update,
  transactions,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  search: TransactionsSearch
  update: (p: Partial<TransactionsSearch>) => void
  transactions: Transaction[]
}) {
  const { categories, accounts, paymentMethods } = useRefData()
  const tags = [...new Set(transactions.flatMap((t) => t.tags))].sort()
  const set = (key: keyof TransactionsSearch) => (v: string) => update({ [key]: v === ALL ? undefined : v })

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent aria-describedby={undefined}>
        <SheetHeader>
          <SheetTitle>Filter & sort</SheetTitle>
        </SheetHeader>
        <SheetBody className="grid gap-4">
          <div className="grid gap-1.5">
            <Label>Type</Label>
            <Segmented
              value={search.type ?? ALL}
              onValueChange={set('type')}
              options={[
                { value: ALL, label: 'All' },
                { value: 'expense', label: 'Expense' },
                { value: 'income', label: 'Income' },
                { value: 'transfer', label: 'Transfer' },
              ]}
            />
          </div>
          <FilterSelect label="Category" value={search.category} onChange={set('category')}>
            <SelectItem value={ALL}>All categories</SelectItem>
            <SelectSeparator />
            {categories
              .filter((c) => c.kind === 'expense')
              .map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            <SelectSeparator />
            {categories
              .filter((c) => c.kind === 'income')
              .map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
          </FilterSelect>
          <div className="grid grid-cols-2 gap-3">
            <FilterSelect label="Account" value={search.account} onChange={set('account')}>
              <SelectItem value={ALL}>All accounts</SelectItem>
              {accounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </FilterSelect>
            <FilterSelect label="Payment method" value={search.method} onChange={set('method')}>
              <SelectItem value={ALL}>All methods</SelectItem>
              {paymentMethods.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.name}
                </SelectItem>
              ))}
            </FilterSelect>
          </div>
          {tags.length > 0 && (
            <div className="grid gap-1.5">
              <Label>Tag</Label>
              <div className="flex flex-wrap gap-1.5">
                {tags.map((t) => (
                  <button key={t} type="button" onClick={() => update({ tag: search.tag === t ? undefined : t })}>
                    <Badge variant={search.tag === t ? 'default' : 'outline'} className="h-7 px-3 text-[12px]">
                      #{t}
                    </Badge>
                  </button>
                ))}
              </div>
            </div>
          )}
          <FilterSelect label="Sort by" value={search.sort ?? 'newest'} onChange={(v) => update({ sort: v === 'newest' ? undefined : (v as TransactionsSearch['sort']) })}>
            {Object.entries(SORT_LABELS).map(([k, label]) => (
              <SelectItem key={k} value={k}>
                {label}
              </SelectItem>
            ))}
          </FilterSelect>
        </SheetBody>
        <SheetFooter>
          <Button
            variant="outline"
            className="flex-1"
            onClick={() => update({ type: undefined, category: undefined, account: undefined, method: undefined, tag: undefined, sort: undefined })}
          >
            Reset
          </Button>
          <Button className="flex-1" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

function FilterSelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string
  value: string | undefined
  onChange: (v: string) => void
  children: React.ReactNode
}) {
  return (
    <div className="grid gap-1.5">
      <Label>{label}</Label>
      <Select value={value ?? ALL} onValueChange={onChange}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>{children}</SelectContent>
      </Select>
    </div>
  )
}
