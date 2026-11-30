import type { ColorKey, Transaction } from '@/db/schema'
import { daysInMonthKey, parseDate } from '@/lib/dates'
import { round2 } from '@/lib/utils'

export interface PeriodSummary {
  income: number
  expense: number
  net: number
  /** Percentage of income kept; null without income. */
  savingsRate: number | null
  count: number
}

export function summarize(txs: readonly Transaction[]): PeriodSummary {
  let income = 0
  let expense = 0
  let count = 0
  for (const t of txs) {
    if (t.type === 'income') income += t.amount
    else if (t.type === 'expense') expense += t.amount
    else continue
    count++
  }
  income = round2(income)
  expense = round2(expense)
  const net = round2(income - expense)
  return { income, expense, net, savingsRate: income > 0 ? (net / income) * 100 : null, count }
}

export const UNCATEGORIZED = '__none__'

export function totalsByCategory(txs: readonly Transaction[], type: 'expense' | 'income' = 'expense'): Map<string, number> {
  const map = new Map<string, number>()
  for (const t of txs) {
    if (t.type !== type) continue
    const key = t.categoryId ?? UNCATEGORIZED
    map.set(key, (map.get(key) ?? 0) + t.amount)
  }
  for (const [k, v] of map) map.set(k, round2(v))
  return map
}

export function totalsBy<K extends string>(txs: readonly Transaction[], key: (t: Transaction) => K | null, type: 'expense' | 'income' = 'expense') {
  const map = new Map<K, number>()
  for (const t of txs) {
    if (t.type !== type) continue
    const k = key(t)
    if (k == null) continue
    map.set(k, (map.get(k) ?? 0) + t.amount)
  }
  return map
}

/** Spending per day of the month (index 0 = day 1). */
export function dailyExpenses(txs: readonly Transaction[], monthKey: string): number[] {
  const days = new Array<number>(daysInMonthKey(monthKey)).fill(0)
  for (const t of txs) {
    if (t.type !== 'expense' || !t.date.startsWith(monthKey)) continue
    const d = Number(t.date.slice(8, 10)) - 1
    if (d >= 0 && d < days.length) days[d] += t.amount
  }
  return days.map(round2)
}

export function cumulative(values: readonly number[]): number[] {
  let run = 0
  return values.map((v) => (run = round2(run + v)))
}

/** Expenses within days 1..dayCut of their month — for fair month-to-date comparisons. */
export function untilDayOfMonth(txs: readonly Transaction[], dayCut: number): Transaction[] {
  return txs.filter((t) => Number(t.date.slice(8, 10)) <= dayCut)
}

/** Monday = 0 … Sunday = 6 */
export function weekdayIndex(date: string): number {
  return (parseDate(date).getDay() + 6) % 7
}

export function expensesByWeekday(txs: readonly Transaction[]): number[] {
  const out = new Array<number>(7).fill(0)
  for (const t of txs) if (t.type === 'expense') out[weekdayIndex(t.date)] += t.amount
  return out.map(round2)
}

export function largestExpense(txs: readonly Transaction[]): Transaction | null {
  let best: Transaction | null = null
  for (const t of txs) if (t.type === 'expense' && (!best || t.amount > best.amount)) best = t
  return best
}

export interface Slice {
  key: string
  name: string
  value: number
  color: ColorKey
}

/** Folds categories beyond the top N into "Other" so a donut never exceeds N+1 slices. */
export function foldSlices(slices: readonly Slice[], top = 5): Slice[] {
  const sorted = [...slices].sort((a, b) => b.value - a.value)
  if (sorted.length <= top + 1) return sorted
  const rest = sorted.slice(top)
  return [...sorted.slice(0, top), { key: '__other__', name: 'Other', value: round2(rest.reduce((s, r) => s + r.value, 0)), color: 'slate' }]
}
