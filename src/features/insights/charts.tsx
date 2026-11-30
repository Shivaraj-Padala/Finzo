import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartLegend, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { COLOR_VAR } from '@/components/shared/icons'
import type { ColorKey, Transaction } from '@/db/schema'
import { useMoney } from '@/features/data/ref-data'
import { addMonthKey, formatDate, formatMonth } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { cumulative, dailyExpenses } from './stats'

const axisTick = { fontSize: 11 }
const GRID = <CartesianGrid vertical={false} strokeWidth={1} />

// ---------------------------------------------------------------------------------------------
// Spending trend: daily bars, weekly comparison, or cumulative pace vs last month
// ---------------------------------------------------------------------------------------------

export type TrendMode = 'daily' | 'weekly' | 'pace'

export function SpendingTrendChart({
  monthKey,
  current,
  previous,
  today,
  mode,
  className,
}: {
  monthKey: string
  current: readonly Transaction[]
  previous: readonly Transaction[]
  today: string
  mode: TrendMode
  className?: string
}) {
  const money = useMoney()
  const isCurrent = today.startsWith(monthKey)
  const dayCut = isCurrent ? Number(today.slice(8, 10)) : Infinity
  const prevKey = addMonthKey(monthKey, -1)
  const cur = dailyExpenses(current, monthKey)
  const prev = dailyExpenses(previous, prevKey)
  const label = (day: number) => formatDate(`${monthKey}-${String(day).padStart(2, '0')}`, { day: 'numeric', month: 'short' })
  const thisLabel = formatMonth(monthKey, 'short', false)
  const prevLabel = formatMonth(prevKey, 'short', false)

  if (mode === 'daily') {
    const data = cur.map((amount, i) => ({ day: i + 1, amount: i + 1 > dayCut ? null : amount }))
    const config: ChartConfig = { amount: { label: 'Spent', color: 'var(--chart-accent)' } }
    return (
      <ChartContainer config={config} className={cn('h-48', className)}>
        <BarChart data={data} margin={{ top: 8, right: 4, left: 4, bottom: 0 }} barCategoryGap={2}>
          {GRID}
          <XAxis dataKey="day" tickLine={false} axisLine={false} tick={axisTick} interval="preserveStartEnd" minTickGap={14} />
          <YAxis tickLine={false} axisLine={false} tick={axisTick} width={44} tickFormatter={money.compact} />
          <Tooltip
            cursor
            content={<ChartTooltipContent config={config} valueFormatter={money.format} labelFormatter={(d) => label(Number(d))} />}
          />
          <Bar animationDuration={500} animationBegin={0} dataKey="amount" fill="var(--color-amount)" radius={[4, 4, 0, 0]} maxBarSize={14} />
        </BarChart>
      </ChartContainer>
    )
  }

  if (mode === 'weekly') {
    const weeks = (arr: number[], cut: number) => {
      const out = [0, 0, 0, 0, 0]
      arr.forEach((v, i) => {
        if (i + 1 <= cut) out[Math.min(4, Math.floor(i / 7))] += v
      })
      return out
    }
    const cw = weeks(cur, dayCut)
    const pw = weeks(prev, Infinity)
    const lastWeek = isCurrent ? Math.min(4, Math.floor((dayCut - 1) / 7)) : 4
    const data = cw.map((v, i) => ({
      week: `Week ${i + 1}`,
      current: i <= lastWeek ? Math.round(v) : null,
      previous: Math.round(pw[i]),
    }))
    const config: ChartConfig = {
      current: { label: thisLabel, color: 'var(--chart-accent)' },
      previous: { label: prevLabel, color: 'var(--chart-muted)' },
    }
    return (
      <div className={className}>
        <ChartContainer config={config} className="h-48">
          <BarChart data={data} margin={{ top: 8, right: 4, left: 4, bottom: 0 }} barGap={2} barCategoryGap="22%">
            {GRID}
            <XAxis dataKey="week" tickLine={false} axisLine={false} tick={axisTick} tickFormatter={(w: string) => w.replace('Week ', 'W')} />
            <YAxis tickLine={false} axisLine={false} tick={axisTick} width={44} tickFormatter={money.compact} />
            <Tooltip cursor content={<ChartTooltipContent config={config} valueFormatter={money.format} />} />
            <Bar animationDuration={500} animationBegin={0} dataKey="previous" fill="var(--color-previous)" radius={[4, 4, 0, 0]} maxBarSize={20} />
            <Bar animationDuration={500} animationBegin={0} dataKey="current" fill="var(--color-current)" radius={[4, 4, 0, 0]} maxBarSize={20} />
          </BarChart>
        </ChartContainer>
        <ChartLegend config={config} className="mt-2 justify-center" />
      </div>
    )
  }

  // Cumulative pace
  const curCum = cumulative(cur)
  const prevCum = cumulative(prev)
  const days = Math.max(cur.length, prev.length)
  const data = Array.from({ length: days }, (_, i) => ({
    day: i + 1,
    current: i < cur.length && i + 1 <= dayCut ? curCum[i] : null,
    previous: i < prev.length ? prevCum[i] : null,
  }))
  const config: ChartConfig = {
    current: { label: thisLabel, color: 'var(--chart-accent)' },
    previous: { label: prevLabel, color: 'var(--chart-muted)' },
  }
  return (
    <div className={className}>
      <ChartContainer config={config} className="h-48">
        <AreaChart data={data} margin={{ top: 8, right: 6, left: 4, bottom: 0 }}>
          <defs>
            <linearGradient id="pace-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-current)" stopOpacity={0.16} />
              <stop offset="100%" stopColor="var(--color-current)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          {GRID}
          <XAxis dataKey="day" tickLine={false} axisLine={false} tick={axisTick} interval="preserveStartEnd" minTickGap={14} />
          <YAxis tickLine={false} axisLine={false} tick={axisTick} width={44} tickFormatter={money.compact} />
          <Tooltip
            content={<ChartTooltipContent config={config} valueFormatter={money.format} labelFormatter={(d) => `Day ${d}`} />}
          />
          <Area animationDuration={500} animationBegin={0}
            dataKey="previous"
            type="monotone"
            stroke="var(--color-previous)"
            strokeWidth={2}
            fill="transparent"
            dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--card)' }}
            connectNulls={false}
          />
          <Area animationDuration={500} animationBegin={0}
            dataKey="current"
            type="monotone"
            stroke="var(--color-current)"
            strokeWidth={2}
            fill="url(#pace-fill)"
            dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--card)' }}
            connectNulls={false}
          />
        </AreaChart>
      </ChartContainer>
      <ChartLegend config={config} className="mt-2 justify-center" />
    </div>
  )
}

// ---------------------------------------------------------------------------------------------
// Category donut (≤ 6 slices; caller folds the tail into "Other")
// ---------------------------------------------------------------------------------------------

export interface Slice {
  key: string
  name: string
  value: number
  color: ColorKey
}

export function CategoryDonut({
  slices,
  centerLabel,
  centerValue,
  className,
}: {
  slices: readonly Slice[]
  centerLabel: string
  centerValue: string
  className?: string
}) {
  const money = useMoney()
  const data = slices.map((s) => ({ ...s, fill: COLOR_VAR[s.color] }))
  return (
    <div className={cn('relative aspect-square w-full max-w-[200px]', className)}>
      <ChartContainer config={{}} className="h-full">
        <PieChart>
          <Tooltip content={<ChartTooltipContent valueFormatter={money.format} hideLabel />} />
          <Pie animationDuration={500} animationBegin={0}
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius="68%"
            outerRadius="100%"
            stroke="var(--card)"
            strokeWidth={2}
            cornerRadius={4}
            paddingAngle={data.length > 1 ? 1 : 0}
            startAngle={90}
            endAngle={-270}
          >
            {data.map((d) => (
              <Cell key={d.key} fill={d.fill} />
            ))}
          </Pie>
        </PieChart>
      </ChartContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[11.5px] font-medium text-muted-foreground">{centerLabel}</span>
        <span className="text-lg font-semibold tracking-tight">{centerValue}</span>
      </div>
    </div>
  )
}

/** Folds categories beyond the top N into "Other" so the donut never exceeds N+1 slices. */
export function foldSlices(slices: Slice[], top = 5): Slice[] {
  const sorted = [...slices].sort((a, b) => b.value - a.value)
  if (sorted.length <= top + 1) return sorted
  const rest = sorted.slice(top)
  return [...sorted.slice(0, top), { key: '__other__', name: 'Other', value: rest.reduce((s, r) => s + r.value, 0), color: 'slate' }]
}

// ---------------------------------------------------------------------------------------------
// Monthly cash flow: income vs expenses
// ---------------------------------------------------------------------------------------------

export function CashflowChart({
  data,
  className,
}: {
  data: { key: string; income: number; expense: number }[]
  className?: string
}) {
  const money = useMoney()
  const config: ChartConfig = {
    income: { label: 'Income', color: 'var(--chart-income)' },
    expense: { label: 'Expenses', color: 'var(--chart-expense)' },
  }
  const rows = data.map((d) => ({ ...d, label: formatMonth(d.key, 'short', false) }))
  return (
    <div className={className}>
      <ChartContainer config={config} className="h-56">
        <BarChart data={rows} margin={{ top: 8, right: 4, left: 4, bottom: 0 }} barGap={2} barCategoryGap="24%">
          {GRID}
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axisTick} />
          <YAxis tickLine={false} axisLine={false} tick={axisTick} width={44} tickFormatter={money.compact} />
          <Tooltip
            cursor
            content={
              <ChartTooltipContent
                config={config}
                valueFormatter={money.format}
                labelFormatter={(_l, p) => formatMonth(String(p[0]?.payload?.key ?? ''), 'long')}
              />
            }
          />
          <Bar animationDuration={500} animationBegin={0} dataKey="income" fill="var(--color-income)" radius={[4, 4, 0, 0]} maxBarSize={18} />
          <Bar animationDuration={500} animationBegin={0} dataKey="expense" fill="var(--color-expense)" radius={[4, 4, 0, 0]} maxBarSize={18} />
        </BarChart>
      </ChartContainer>
      <ChartLegend config={config} className="mt-2 justify-center" />
    </div>
  )
}

// ---------------------------------------------------------------------------------------------
// Savings rate over months (single series)
// ---------------------------------------------------------------------------------------------

export function SavingsRateChart({ data, className }: { data: { key: string; rate: number | null }[]; className?: string }) {
  const config: ChartConfig = { rate: { label: 'Savings rate', color: 'var(--chart-accent)' } }
  const rows = data.map((d) => ({ ...d, label: formatMonth(d.key, 'short', false) }))
  return (
    <ChartContainer config={config} className={cn('h-40', className)}>
      <LineChart data={rows} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
        {GRID}
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axisTick} />
        <YAxis tickLine={false} axisLine={false} tick={axisTick} width={40} tickFormatter={(v: number) => `${v}%`} />
        <Tooltip
          content={
            <ChartTooltipContent
              config={config}
              valueFormatter={(v) => `${Math.round(v)}%`}
              labelFormatter={(_l, p) => formatMonth(String(p[0]?.payload?.key ?? ''), 'long')}
            />
          }
        />
        <Line animationDuration={500} animationBegin={0}
          dataKey="rate"
          type="monotone"
          stroke="var(--color-rate)"
          strokeWidth={2}
          dot={{ r: 3.5, strokeWidth: 2, stroke: 'var(--card)', fill: 'var(--color-rate)' }}
          activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--card)' }}
          connectNulls
        />
      </LineChart>
    </ChartContainer>
  )
}

// ---------------------------------------------------------------------------------------------
// Simple single-series columns (e.g. by weekday)
// ---------------------------------------------------------------------------------------------

export function ColumnsChart({
  data,
  className,
  seriesLabel,
}: {
  data: { label: string; value: number; highlight?: boolean }[]
  className?: string
  seriesLabel: string
}) {
  const money = useMoney()
  const config: ChartConfig = { value: { label: seriesLabel, color: 'var(--chart-accent)' } }
  return (
    <ChartContainer config={config} className={cn('h-40', className)}>
      <BarChart data={data} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
        {GRID}
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axisTick} />
        <YAxis tickLine={false} axisLine={false} tick={axisTick} width={44} tickFormatter={money.compact} />
        <Tooltip cursor content={<ChartTooltipContent config={config} valueFormatter={money.format} />} />
        <Bar animationDuration={500} animationBegin={0} dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={24}>
          {data.map((d) => (
            <Cell key={d.label} fill="var(--color-value)" fillOpacity={d.highlight === false ? 0.45 : 1} />
          ))}
        </Bar>
      </BarChart>
    </ChartContainer>
  )
}

// ---------------------------------------------------------------------------------------------
// Ranked horizontal bars rendered in HTML (doubles as the table view)
// ---------------------------------------------------------------------------------------------

export function RankedBars({
  rows,
  total,
  className,
}: {
  rows: { key: string; label: string; value: number; icon?: React.ReactNode }[]
  total: number
  className?: string
}) {
  const money = useMoney()
  const max = Math.max(...rows.map((r) => r.value), 1)
  return (
    <ul className={cn('grid gap-3', className)}>
      {rows.map((r) => (
        <li key={r.key} className="grid gap-1.5">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2 truncate font-medium">
              {r.icon}
              <span className="truncate">{r.label}</span>
            </span>
            <span className="shrink-0 tabular-nums">
              <span className="font-semibold">{money.format(r.value)}</span>
              <span className="ml-1.5 text-[12px] text-muted-foreground">{total > 0 ? Math.round((r.value / total) * 100) : 0}%</span>
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-[var(--chart-accent)]" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}
